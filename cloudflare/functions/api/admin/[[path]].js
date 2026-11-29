import { verifyAccess } from "../../_shared/access.js";
import { errorResponse, HttpError, json, readJson } from "../../_shared/http.js";
import { checkRateLimit, rateLimitResponse, getClientKey } from "../../_shared/ratelimit.js";

const STANDING_IDS = new Set(["la-liga", "hypermotion"]);
const ID_PATTERN = /^[a-z0-9-]{1,48}$/;
const ACCENT_PATTERN = /^#[0-9a-f]{6}$/i;
const LOGO_PATTERN = /^[a-zA-Z0-9._-]{1,180}$/;
const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "DELETE", "OPTIONS"]);

function requiredText(value, label, maxLength = 100) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${label} is required and must be at most ${maxLength} characters.`);
  }
  return value.trim();
}

function validateObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Send a JSON object.");
  }
  return body;
}

function validateClub(body) {
  validateObject(body);
  const standingId = requiredText(body.standingId, "Standing");
  const name = requiredText(body.name, "Club name");
  const short = requiredText(body.short, "Club code", 8).toUpperCase();
  const logo = typeof body.logo === "string" ? body.logo.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim().slice(0, 80) : "";
  const accent = typeof body.accent === "string" ? body.accent.trim() : "";
  if (!STANDING_IDS.has(standingId)) throw new HttpError(400, "Choose a valid standing.");
  if (logo && (!LOGO_PATTERN.test(logo) || logo.includes(".."))) throw new HttpError(400, "Use a logo filename from the Images folder.");
  if (!ACCENT_PATTERN.test(accent)) throw new HttpError(400, "Accent must be a six-digit hex color.");
  if (Object.keys(body).length > 10) throw new HttpError(400, "Unexpected fields in request.");
  return { standingId, name, short, logo, location, accent };
}

function validateFixture(body) {
  validateObject(body);
  const standingId = requiredText(body.standingId, "Standing");
  const homeClubId = requiredText(body.homeClubId, "Home club", 48);
  const awayClubId = requiredText(body.awayClubId, "Away club", 48);
  const scheduledAt = requiredText(body.scheduledAt, "Kickoff time", 40);
  const date = new Date(scheduledAt);
  if (!STANDING_IDS.has(standingId)) throw new HttpError(400, "Choose a valid standing.");
  if (!ID_PATTERN.test(homeClubId) || !ID_PATTERN.test(awayClubId) || homeClubId === awayClubId) {
    throw new HttpError(400, "Choose two different clubs.");
  }
  if (!Number.isFinite(date.getTime())) throw new HttpError(400, "Kickoff time is invalid.");
  const year = date.getFullYear();
  if (year < 2020 || year > 2100) throw new HttpError(400, "Kickoff time is out of range.");
  if (Object.keys(body).length > 6) throw new HttpError(400, "Unexpected fields in request.");
  return { standingId, homeClubId, awayClubId, scheduledAt: date.toISOString() };
}

async function validateFixtureClubs(db, fixture) {
  const result = await db.prepare(
    "SELECT id, standing_id FROM clubs WHERE id IN (?, ?)"
  ).bind(fixture.homeClubId, fixture.awayClubId).all();
  if (result.results.length !== 2 || result.results.some((club) => club.standing_id !== fixture.standingId)) {
    throw new HttpError(400, "Both clubs must belong to the selected standing.");
  }
}

async function requireAdmin(request, env) {
  const origin = request.headers.get("Origin");
  const requestOrigin = new URL(request.url).origin;
  if (!origin || origin !== requestOrigin) {
    throw new HttpError(403, "Admin changes must come from the Cloudflare admin site.");
  }
  const cfAccessJwt = request.headers.get("cf-access-jwt-assertion");
  if (!cfAccessJwt) {
    throw new HttpError(401, "Sign in through Cloudflare Access to continue.");
  }
  const access = await verifyAccess(request, env);
  if (!access.configured) throw new HttpError(503, "Configure Cloudflare Access before enabling admin actions.");
  if (!access.authorized) throw new HttpError(401, "Sign in through Cloudflare Access to continue.");
  return access.email;
}

function validateResourceId(id) {
  if (!id || typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id)) {
    throw new HttpError(400, "Invalid resource ID.");
  }
  return id;
}

async function audit(env, actor, action, resource, resourceId, detail) {
  try {
    await env.DB.prepare(
      "INSERT INTO audit_log (actor, action, resource, resource_id, detail) VALUES (?, ?, ?, ?, ?)"
    ).bind(actor, action, resource, resourceId || null, detail ? JSON.stringify(detail) : null).run();
  } catch (err) {
    console.error("Audit log write failed:", err);
  }
}

async function handleRequest(context) {
  const { request, env } = context;

  if (!ALLOWED_METHODS.has(request.method)) {
    throw new HttpError(405, "Method not allowed.");
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const clientKey = getClientKey(request);
  const rl = await checkRateLimit(env, `admin:${clientKey}`, 30, 60);
  if (!rl.allowed) return rateLimitResponse();

  const identity = await requireAdmin(request, env);

  const parts = new URL(request.url).pathname.split("/").filter(Boolean).slice(2);
  const resource = parts[0];
  const id = parts[1];

  if (resource === "clubs" && request.method === "POST" && !id) {
    const club = validateClub(await readJson(request));
    const clubId = crypto.randomUUID().replace(/-/g, "");
    const order = await env.DB.prepare(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM clubs WHERE standing_id = ?"
    ).bind(club.standingId).first();
    await env.DB.prepare(`
      INSERT INTO clubs (id, standing_id, sort_order, name, short, logo, location, accent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(clubId, club.standingId, order.next_order, club.name, club.short, club.logo, club.location, club.accent).run();
    await audit(env, identity, "CREATE", "club", clubId, { name: club.name, standingId: club.standingId });
    return json({ id: clubId, updatedBy: identity }, 201);
  }

  if (resource === "clubs" && request.method === "PUT" && id) {
    const safeId = validateResourceId(id);
    const club = validateClub(await readJson(request));
    const existing = await env.DB.prepare("SELECT standing_id FROM clubs WHERE id = ?").bind(safeId).first();
    if (!existing) throw new HttpError(404, "Club not found.");
    if (existing.standing_id !== club.standingId) {
      const fixture = await env.DB.prepare(
        "SELECT id FROM fixtures WHERE home_club_id = ? OR away_club_id = ? LIMIT 1"
      ).bind(safeId, safeId).first();
      if (fixture) throw new HttpError(409, "A club used in a fixture cannot be moved to another standing.");
    }
    const result = await env.DB.prepare(`
      UPDATE clubs SET standing_id = ?, name = ?, short = ?, logo = ?, location = ?, accent = ?
      WHERE id = ?
    `).bind(club.standingId, club.name, club.short, club.logo, club.location, club.accent, safeId).run();
    if (!result.meta.changes) throw new HttpError(404, "Club not found.");
    await audit(env, identity, "UPDATE", "club", safeId, { name: club.name });
    return json({ ok: true });
  }

  if (resource === "clubs" && request.method === "DELETE" && id) {
    const safeId = validateResourceId(id);
    const existing = await env.DB.prepare("SELECT name FROM clubs WHERE id = ?").bind(safeId).first();
    const result = await env.DB.prepare("DELETE FROM clubs WHERE id = ?").bind(safeId).run();
    if (!result.meta.changes) throw new HttpError(404, "Club not found.");
    await audit(env, identity, "DELETE", "club", safeId, { name: existing?.name });
    return json({ ok: true });
  }

  if (resource === "fixtures" && request.method === "POST" && !id) {
    const fixture = validateFixture(await readJson(request));
    await validateFixtureClubs(env.DB, fixture);
    const fixtureId = crypto.randomUUID().replace(/-/g, "");
    await env.DB.prepare(`
      INSERT INTO fixtures (id, standing_id, home_club_id, away_club_id, scheduled_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(fixtureId, fixture.standingId, fixture.homeClubId, fixture.awayClubId, fixture.scheduledAt).run();
    await audit(env, identity, "CREATE", "fixture", fixtureId, { home: fixture.homeClubId, away: fixture.awayClubId });
    return json({ id: fixtureId }, 201);
  }

  if (resource === "fixtures" && request.method === "PUT" && id) {
    const safeId = validateResourceId(id);
    const fixture = validateFixture(await readJson(request));
    await validateFixtureClubs(env.DB, fixture);
    const existing = await env.DB.prepare(
      "SELECT home_club_id, away_club_id FROM fixtures WHERE id = ?"
    ).bind(safeId).first();
    if (!existing) throw new HttpError(404, "Fixture not found.");
    if (existing.home_club_id !== fixture.homeClubId || existing.away_club_id !== fixture.awayClubId) {
      await env.DB.prepare(`
        UPDATE fixtures
        SET standing_id = ?, home_club_id = ?, away_club_id = ?, scheduled_at = ?,
            status = 'scheduled', home_goals = NULL, away_goals = NULL, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(fixture.standingId, fixture.homeClubId, fixture.awayClubId, fixture.scheduledAt, safeId).run();
      await audit(env, identity, "UPDATE_CLUBS", "fixture", safeId, { home: fixture.homeClubId, away: fixture.awayClubId });
      return json({ ok: true, resultCleared: true });
    }
    const result = await env.DB.prepare(`
      UPDATE fixtures
      SET standing_id = ?, home_club_id = ?, away_club_id = ?, scheduled_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(fixture.standingId, fixture.homeClubId, fixture.awayClubId, fixture.scheduledAt, safeId).run();
    if (!result.meta.changes) throw new HttpError(404, "Fixture not found.");
    await audit(env, identity, "UPDATE", "fixture", safeId, { scheduledAt: fixture.scheduledAt });
    return json({ ok: true });
  }

  if (resource === "fixtures" && request.method === "DELETE" && id) {
    const safeId = validateResourceId(id);
    const result = await env.DB.prepare("DELETE FROM fixtures WHERE id = ?").bind(safeId).run();
    if (!result.meta.changes) throw new HttpError(404, "Fixture not found.");
    await audit(env, identity, "DELETE", "fixture", safeId, null);
    return json({ ok: true });
  }

  if (resource === "results" && request.method === "POST" && id) {
    const safeId = validateResourceId(id);
    const body = validateObject(await readJson(request));
    if (Object.keys(body).length > 2) throw new HttpError(400, "Unexpected fields in request.");
    const validScore = (value) => (typeof value === "number"
      || (typeof value === "string" && value.trim() !== ""))
      && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 99;
    if (!validScore(body.homeGoals) || !validScore(body.awayGoals)) {
      throw new HttpError(400, "Enter whole-number scores from 0 to 99.");
    }
    const homeGoals = Number(body.homeGoals);
    const awayGoals = Number(body.awayGoals);
    const result = await env.DB.prepare(`
      UPDATE fixtures
      SET status = 'completed', home_goals = ?, away_goals = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(homeGoals, awayGoals, safeId).run();
    if (!result.meta.changes) throw new HttpError(404, "Fixture not found.");
    await audit(env, identity, "SET_RESULT", "fixture", safeId, { homeGoals, awayGoals });
    return json({ ok: true });
  }

  if (resource === "results" && request.method === "DELETE" && id) {
    const safeId = validateResourceId(id);
    const result = await env.DB.prepare(`
      UPDATE fixtures
      SET status = 'scheduled', home_goals = NULL, away_goals = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(safeId).run();
    if (!result.meta.changes) throw new HttpError(404, "Fixture not found.");
    await audit(env, identity, "CLEAR_RESULT", "fixture", safeId, null);
    return json({ ok: true });
  }

  throw new HttpError(404, "Admin endpoint not found.");
}

export async function onRequest(context) {
  try {
    return await handleRequest(context);
  } catch (error) {
    return errorResponse(error);
  }
}
