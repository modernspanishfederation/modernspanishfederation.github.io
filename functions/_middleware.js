import { checkSession, isLocalHost } from "./_shared/session.js";
import { gateResponse, turnstileConfigured } from "./_shared/gate.js";
import { isAdminPath, textResponse, withSecurityHeaders } from "./_shared/security.js";

// Only these well-known crawlers can skip the human check, and only when
// ALLOW_SEARCH_BOTS="true". The user-agent is spoofable, so pair this with the
// WAF rule in SECURITY.md that blocks fake crawlers (cf.client.bot is verified by Cloudflare).
const SEARCH_BOTS = /(googlebot|bingbot|duckduckbot|applebot)/i;

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const isApi = path.startsWith("/api/");
  const safeMethod = method === "GET" || method === "HEAD";
  const finish = (response) => withSecurityHeaders(response, url);

  // 1. Only ever serve the real domain. *.pages.dev and www redirect to it, because
  //    Cloudflare WAF / rate limiting / Access rules do not apply on pages.dev.
  const canonical = env.CANONICAL_HOST;
  if (canonical && !isLocalHost(url.hostname) && url.hostname !== canonical) {
    const redirectable = url.hostname.endsWith(".pages.dev") || url.hostname === `www.${canonical}`;
    if (redirectable && safeMethod) {
      return finish(new Response(null, {
        status: 301,
        headers: { Location: `https://${canonical}${path}${url.search}`, "Cache-Control": "no-store" }
      }));
    }
    return finish(textResponse(403, "Forbidden"));
  }

  // 2. The website itself is read-only. (The API decides its own methods.)
  if (!isApi && !safeMethod) {
    return finish(textResponse(405, "Method not allowed", { Allow: "GET, HEAD" }));
  }

  // 3. Human verification. Everything except the verify endpoint needs a valid session cookie.
  if (path !== "/api/verify") {
    const userAgent = request.headers.get("user-agent") || "";
    const crawlerAllowed = env.ALLOW_SEARCH_BOTS === "true" && safeMethod && !isAdminPath(path) && SEARCH_BOTS.test(userAgent);

    if (!crawlerAllowed) {
      const session = await checkSession(request, env, url);
      if (session === "misconfigured") {
        return finish(textResponse(503, "This site is not configured yet. (Missing SESSION_SECRET.)"));
      }
      if (session !== "ok") {
        if (isApi) return finish(jsonResponse(401, { error: "verification_required" }));
        const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
        if (safeMethod && wantsHtml) {
          if (!turnstileConfigured(env)) {
            return finish(textResponse(503, "This site is not configured yet. (Missing Turnstile keys.)"));
          }
          return finish(gateResponse(env, method));
        }
        return finish(textResponse(403, "Forbidden"));
      }
    }
  }

  return finish(await next());
}
