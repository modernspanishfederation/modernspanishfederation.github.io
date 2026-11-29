import { json, HttpError, readJson, errorResponse } from "../_shared/http.js";
import { createSessionCookie, isLocalHost, sessionConfigured } from "../_shared/session.js";
import { turnstileConfigured } from "../_shared/gate.js";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const EXPECTED_ACTION = "msf_gate";

export async function onRequest({ request, env }) {
  try {
    if (request.method !== "POST") throw new HttpError(405, "Method not allowed.");

    const url = new URL(request.url);

    // Must be a same-origin browser request (blocks cross-site form posts and simple scripts).
    const origin = request.headers.get("origin");
    if (!origin || origin !== url.origin) throw new HttpError(403, "Forbidden.");
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin") throw new HttpError(403, "Forbidden.");

    if (!sessionConfigured(env) || !turnstileConfigured(env)) {
      throw new HttpError(503, "Verification is not configured yet.");
    }

    const body = await readJson(request);
    const token = body && typeof body === "object" ? body.token : "";
    if (typeof token !== "string" || token.length < 10 || token.length > 2048) {
      throw new HttpError(400, "Verification failed. Please try again.");
    }

    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET_KEY);
    form.append("response", token);
    form.append("idempotency_key", crypto.randomUUID());
    const ip = request.headers.get("cf-connecting-ip");
    if (ip) form.append("remoteip", ip);

    let result;
    try {
      const response = await fetch(SITEVERIFY_URL, { method: "POST", body: form });
      result = await response.json();
    } catch (error) {
      console.error("Turnstile siteverify request failed:", error);
      throw new HttpError(502, "Could not reach the verification service. Please try again.");
    }

    if (!result || result.success !== true) {
      throw new HttpError(403, "Verification failed. Please try again.");
    }
    // A token must have been issued for THIS site and THIS widget action.
    if (!isLocalHost(url.hostname)) {
      const expectedHost = env.CANONICAL_HOST || url.hostname;
      if (result.hostname !== expectedHost || result.action !== EXPECTED_ACTION) {
        throw new HttpError(403, "Verification failed. Please try again.");
      }
    }

    const cookie = await createSessionCookie(request, env, url);
    return json({ ok: true }, 200, { "Set-Cookie": cookie });
  } catch (error) {
    return errorResponse(error);
  }
}
