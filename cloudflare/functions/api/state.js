import { json, errorResponse } from "../_shared/http.js";
import { checkRateLimit, rateLimitResponse, getClientKey } from "../_shared/ratelimit.js";

const ALLOWED_METHODS = new Set(["GET", "OPTIONS"]);

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowedOrigins = (env.ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!origin || !allowedOrigins.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    "Access-Control-Allow-Credentials": "false",
    "Vary": "Origin"
  };
}

function createStats(club) {
  return {
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
    form: [],
    ...club
  };
}

export async function onRequest({ request, env }) {
  const headers = corsHeaders(request, env);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  if (!ALLOWED_METHODS.has(request.method)) {
    return json({ error: "Method not allowed." }, 405, headers);
  }

  const clientKey = getClientKey(request);
  const rl = await checkRateLimit(env, `state:${clientKey}`, 60, 60);
  if (!rl.allowed) return rateLimitResponse();

  try {
    const clubResult = await env.DB.prepare(
      "SELECT id, standing_id, sort_order, name, short, logo, location, accent FROM clubs ORDER BY standing_id, sort_order, name"
    ).all();
    const fixtureResult = await env.DB.prepare(`
      SELECT f.id, f.standing_id, f.home_club_id, f.away_club_id, f.scheduled_at,
             f.status, f.home_goals, f.away_goals,
             h.name AS home_name, h.logo AS home_logo,
             a.name AS away_name, a.logo AS away_logo
      FROM fixtures f
      JOIN clubs h ON h.id = f.home_club_id
      JOIN clubs a ON a.id = f.away_club_id
      ORDER BY f.scheduled_at DESC
    `).all();
    const clubs = clubResult.results.map(createStats);
    const clubById = new Map(clubs.map((club) => [club.id, club]));
    const standings = {
      "la-liga": [],
      hypermotion: []
    };

    for (const fixture of fixtureResult.results) {
      if (fixture.status !== "completed") continue;
      const home = clubById.get(fixture.home_club_id);
      const away = clubById.get(fixture.away_club_id);
      if (!home || !away) continue;
      const homeGoals = Number(fixture.home_goals);
      const awayGoals = Number(fixture.away_goals);
      home.played += 1;
      away.played += 1;
      home.goalsFor += homeGoals;
      home.goalsAgainst += awayGoals;
      away.goalsFor += awayGoals;
      away.goalsAgainst += homeGoals;

      if (homeGoals > awayGoals) {
        home.wins += 1;
        home.points += 3;
        away.losses += 1;
        home.form.push("W");
        away.form.push("L");
      } else if (homeGoals < awayGoals) {
        away.wins += 1;
        away.points += 3;
        home.losses += 1;
        home.form.push("L");
        away.form.push("W");
      } else {
        home.draws += 1;
        away.draws += 1;
        home.points += 1;
        away.points += 1;
        home.form.push("D");
        away.form.push("D");
      }
    }

    for (const club of clubs) {
      club.goalDifference = club.goalsFor - club.goalsAgainst;
      club.form = club.form.slice(0, 5);
      if (standings[club.standing_id]) standings[club.standing_id].push(club);
    }
    for (const standing of Object.values(standings)) {
      standing.sort((a, b) => b.points - a.points
        || b.goalDifference - a.goalDifference
        || b.goalsFor - a.goalsFor
        || a.name.localeCompare(b.name));
    }

    const fixtures = fixtureResult.results.map((fixture) => ({
      id: fixture.id,
      standingId: fixture.standing_id,
      homeClubId: fixture.home_club_id,
      awayClubId: fixture.away_club_id,
      homeName: fixture.home_name,
      awayName: fixture.away_name,
      homeLogo: fixture.home_logo,
      awayLogo: fixture.away_logo,
      scheduledAt: fixture.scheduled_at,
      status: fixture.status,
      homeGoals: fixture.home_goals,
      awayGoals: fixture.away_goals
    }));

    return json({ clubs, standings, fixtures }, 200, headers);
  } catch (error) {
    return errorResponse(error);
  }
}
