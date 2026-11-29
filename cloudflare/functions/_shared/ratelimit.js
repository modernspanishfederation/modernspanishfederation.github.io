export async function checkRateLimit(env, key, limit, windowSeconds) {
  if (!env.RATE_LIMITER) return { allowed: true };
  try {
    const { success } = await env.RATE_LIMITER.limit({ key });
    return { allowed: success };
  } catch {
    return { allowed: true };
  }
}

export function rateLimitResponse() {
  return new Response(JSON.stringify({ error: "Too many requests. Slow down." }), {
    status: 429,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "60"
    }
  });
}

export function getClientKey(request) {
  const cfIp = request.headers.get("cf-connecting-ip");
  const forwarded = request.headers.get("x-forwarded-for");
  return cfIp || (forwarded ? forwarded.split(",")[0].trim() : "unknown");
}
