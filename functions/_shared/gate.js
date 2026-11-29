import { GATE_CSP } from "./security.js";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

export function turnstileConfigured(env) {
  const key = typeof env.TURNSTILE_SITE_KEY === "string" ? env.TURNSTILE_SITE_KEY : "";
  return Boolean(key) && !key.startsWith("REPLACE_") && typeof env.TURNSTILE_SECRET_KEY === "string" && env.TURNSTILE_SECRET_KEY.length > 0;
}

// The human-check page. Served with HTTP 403 and no-store so it is never cached or indexed.
// Script and styles are static files (gate.js / gate.css) so the CSP needs no inline allowances.
export function gateResponse(env, method) {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <meta name="theme-color" content="#0a0a0a">
    <title>Security check — Modern Spanish Federation</title>
    <link rel="icon" type="image/png" href="/msf-logo.png?v=2">
    <link rel="stylesheet" href="/gate.css?v=1">
    <script src="/gate.js?v=1" defer></script>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  </head>
  <body>
    <main class="gate">
      <img class="gate-logo" src="/msf-logo.png" alt="" width="72" height="72">
      <p class="gate-kicker">MODERN SPANISH FEDERATION</p>
      <h1>Quick security check</h1>
      <p class="gate-copy">Confirm you are a person to continue. This only happens once per browsing session.</p>
      <div class="gate-widget">
        <div class="cf-turnstile"
             data-sitekey="${escapeHtml(env.TURNSTILE_SITE_KEY)}"
             data-action="msf_gate"
             data-theme="dark"
             data-callback="msfVerified"
             data-error-callback="msfError"
             data-expired-callback="msfExpired"
             data-retry="auto"></div>
      </div>
      <p id="gate-status" role="status" aria-live="polite"></p>
      <noscript><p class="is-error">JavaScript is required to complete this check.</p></noscript>
    </main>
  </body>
</html>`;
  return new Response(method === "HEAD" ? null : html, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": GATE_CSP,
      "X-Robots-Tag": "noindex, nofollow, noarchive"
    }
  });
}
