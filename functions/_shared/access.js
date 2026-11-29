let cachedKeys;
let cachedIssuer;
let keysExpireAt = 0;

function decodeBase64Url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function getKeys(issuer) {
  if (cachedKeys && cachedIssuer === issuer && Date.now() < keysExpireAt) {
    return cachedKeys;
  }
  const response = await fetch(`${issuer}/cdn-cgi/access/certs`, { cf: { cacheTtl: 3600 } });
  if (!response.ok) throw new Error(`Could not load Cloudflare Access keys (${response.status}).`);
  const data = await response.json();
  if (!Array.isArray(data.keys)) throw new Error("Cloudflare Access returned an invalid key set.");
  cachedKeys = data.keys;
  cachedIssuer = issuer;
  keysExpireAt = Date.now() + 3600000;
  return cachedKeys;
}

export async function verifyAccess(request, env) {
  const issuer = (env.CF_ACCESS_ISSUER || "").replace(/\/+$/, "");
  const audience = env.CF_ACCESS_AUD || "";
  if (!issuer || !audience || issuer.includes("YOUR-TEAM") || audience.startsWith("REPLACE_")) {
    return { configured: false, authorized: false };
  }

  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return { configured: true, authorized: false };

  if (token.length > 8192) return { configured: true, authorized: false };

  try {
    const segments = token.split(".");
    if (segments.length !== 3) return { configured: true, authorized: false };
    const [encodedHeader, encodedPayload, encodedSignature] = segments;
    if (!encodedHeader || !encodedPayload || !encodedSignature) {
      return { configured: true, authorized: false };
    }
    const header = decodeJson(encodedHeader);
    const claims = decodeJson(encodedPayload);
    if (header.alg !== "RS256" || !header.kid) return { configured: true, authorized: false };

    const keys = await getKeys(issuer);
    const jwk = keys.find((key) => key.kid === header.kid);
    if (!jwk) return { configured: true, authorized: false };

    const publicKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const validSignature = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      decodeBase64Url(encodedSignature),
      new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`)
    );
    const claimAudiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const now = Math.floor(Date.now() / 1000);

    if (!Number.isInteger(Number(claims.iat)) || !Number.isInteger(Number(claims.exp))) {
      return { configured: true, authorized: false };
    }
    const tokenAge = now - Number(claims.iat);
    if (tokenAge > 86400) return { configured: true, authorized: false };

    const validClaims = claims.iss === issuer
      && claimAudiences.includes(audience)
      && Number(claims.exp) > now
      && (claims.nbf == null || Number(claims.nbf) <= now)
      && (claims.iat == null || Number(claims.iat) <= now + 60)
      && typeof claims.sub === "string";

    return {
      configured: true,
      authorized: validSignature && validClaims,
      email: typeof claims.email === "string" ? claims.email : claims.sub
    };
  } catch (error) {
    console.error("Cloudflare Access token verification failed:", error);
    return { configured: true, authorized: false };
  }
}
