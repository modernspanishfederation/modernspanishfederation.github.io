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
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      ...headers
    }
  });
}

export async function readJson(request) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    throw new HttpError(415, "Send the request as JSON.");
  }
  try {
    return await request.json();
  } catch {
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
