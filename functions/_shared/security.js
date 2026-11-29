// One place for every security header the site sends.

const BASE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "0",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), accelerometer=(), gyroscope=(), magnetometer=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Permitted-Cross-Domain-Policies": "none"
};

const COMMON_CSP = [
  "default-src 'none'",
  "img-src 'self' data:",
  "font-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'"
];

// Public site: only our own scripts/styles/images/fonts, and only our own API.
export const PUBLIC_CSP = [
  ...COMMON_CSP,
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  "form-action 'none'"
].join("; ");

export const ADMIN_CSP = [
  ...COMMON_CSP,
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  "form-action 'self'"
].join("; ");

// Verification page: additionally allows Cloudflare Turnstile (script + iframe).
export const GATE_CSP = [
  ...COMMON_CSP,
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self'",
  "connect-src 'self' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "form-action 'none'"
].join("; ");

export function isAdminPath(pathname) {
  return pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
}

// Returns a copy of `response` with all security headers applied.
export function withSecurityHeaders(response, url) {
  const pathname = url.pathname;
  const result = new Response(response.body, response);
  for (const [name, value] of Object.entries(BASE_HEADERS)) result.headers.set(name, value);

  const contentType = result.headers.get("content-type") || "";
  if (contentType.includes("text/html")) {
    if (!result.headers.has("Content-Security-Policy")) {
      result.headers.set("Content-Security-Policy", isAdminPath(pathname) ? ADMIN_CSP : PUBLIC_CSP);
    }
    // Upgrade any stray http:// sub-request on the real (HTTPS) site; skipped for local http testing.
    const csp = result.headers.get("Content-Security-Policy");
    if (url.protocol === "https:" && !/upgrade-insecure-requests/.test(csp)) {
      result.headers.set("Content-Security-Policy", `${csp}; upgrade-insecure-requests`);
    }
    // Never let a shared cache store a page that depends on the visitor's session.
    if (!result.headers.has("Cache-Control") || !/no-store/.test(result.headers.get("Cache-Control"))) {
      result.headers.set("Cache-Control", "private, no-cache");
    }
  }
  if (pathname.startsWith("/api/") || isAdminPath(pathname)) {
    result.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return result;
}

export function textResponse(status, message, headers = {}) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
