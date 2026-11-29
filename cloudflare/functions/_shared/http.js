export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      ...headers
    }
  });
}

export async function readJson(request) {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new HttpError(415, "Send the request as JSON.");
  }
  const contentLength = request.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > 65536) {
    throw new HttpError(413, "Request body too large.");
  }
  try {
    const text = await request.text();
    if (text.length > 65536) throw new HttpError(413, "Request body too large.");
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "The request body is not valid JSON.");
  }
}

export function errorResponse(error) {
  if (error instanceof HttpError) {
    return json({ error: error.message }, error.status);
  }
  if (error && /FOREIGN KEY constraint failed/.test(error.message)) {
    return json({ error: "This item is still used by a fixture." }, 409);
  }
  if (error && /UNIQUE constraint failed: clubs\.standing_id, clubs\.name/.test(error.message)) {
    return json({ error: "A club with this name already exists in that standing." }, 409);
  }
  console.error("Cloudflare API request failed:", error);
  return json({ error: "The request could not be completed." }, 500);
}
