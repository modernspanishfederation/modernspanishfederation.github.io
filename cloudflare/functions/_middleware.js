const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "0",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-site",
  "Cross-Origin-Embedder-Policy": "require-corp"
};

export async function onRequest(context) {
  const { request, next } = context;

  const url = new URL(request.url);

  if (url.pathname.startsWith("/api/") && request.method !== "OPTIONS") {
    const cfRay = request.headers.get("cf-ray");
    if (!cfRay) {
      return new Response(JSON.stringify({ error: "Direct access is not allowed." }), {
        status: 403,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }
  }

  const response = await next();
  const newResponse = new Response(response.body, response);

  for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
    newResponse.headers.set(header, value);
  }

  return newResponse;
}
