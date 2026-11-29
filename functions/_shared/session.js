// Human-verification session.
//
// After a visitor passes the Cloudflare Turnstile check, we hand them a signed
// cookie. The cookie has NO Max-Age/Expires, so the browser keeps it only for
// the current browsing session: refreshing or navigating never asks again, but
// a brand-new session (browser closed and reopened) must verify again.
// As a second safety net the signed payload carries a hard expiry (default 12 h)
// so a browser that never closes still re-verifies eventually.
//
// Cookie value:  v1.<exp>.<nonce>.<ua-fingerprint>.<hmac-sha256 signature>
// The signature uses SESSION_SECRET, which lives only in Cloudflare (never in git).

const encoder = new TextEncoder();
const MIN_SECRET_LENGTH = 32;

export function isLocalHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function cookieName(url) {
  // The __Host- prefix forces Secure + Path=/ + no Domain (cannot be overwritten by subdomains).
  return url.protocol === "https:" ? "__Host-msf_session" : "msf_session";
}

export function sessionConfigured(env) {
  return typeof env.SESSION_SECRET === "string" && env.SESSION_SECRET.length >= MIN_SECRET_LENGTH;
}

export function sessionHours(env) {
  const hours = Number(env.SESSION_MAX_HOURS);
  if (!Number.isFinite(hours) || hours <= 0) return 12;
  return Math.min(hours, 72);
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function userAgentFingerprint(request) {
  const userAgent = request.headers.get("user-agent") || "";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(userAgent));
  return toBase64Url(new Uint8Array(digest).slice(0, 12));
}

function readCookie(request, name) {
  const header = request.headers.get("cookie");
  if (!header) return "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return "";
}

export async function createSessionCookie(request, env, url) {
  const expires = Math.floor(Date.now() / 1000) + Math.round(sessionHours(env) * 3600);
  const nonce = toBase64Url(crypto.getRandomValues(new Uint8Array(12)));
  const fingerprint = await userAgentFingerprint(request);
  const payload = `v1.${expires}.${nonce}.${fingerprint}`;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), encoder.encode(payload));
  const value = `${payload}.${toBase64Url(new Uint8Array(signature))}`;
  const secure = url.protocol === "https:" ? "; Secure" : "";
  // No Max-Age / Expires on purpose: this is a browser-session cookie.
  return `${cookieName(url)}=${value}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

// Returns "ok", "none" (missing/invalid/expired) or "misconfigured".
export async function checkSession(request, env, url) {
  if (!sessionConfigured(env)) return "misconfigured";
  const value = readCookie(request, cookieName(url));
  if (!value || value.length > 512) return "none";
  try {
    const parts = value.split(".");
    if (parts.length !== 5 || parts[0] !== "v1") return "none";
    const [version, expiresText, nonce, fingerprint, signature] = parts;
    const expires = Number(expiresText);
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(expires) || expires <= now) return "none";
    // Reject cookies that claim a lifetime longer than we would ever issue.
    if (expires - now > Math.round(sessionHours(env) * 3600) + 60) return "none";
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(env.SESSION_SECRET),
      fromBase64Url(signature),
      encoder.encode(`${version}.${expiresText}.${nonce}.${fingerprint}`)
    );
    if (!valid) return "none";
    if (fingerprint !== await userAgentFingerprint(request)) return "none";
    return "ok";
  } catch {
    return "none";
  }
}
