export class HttpError extends Error {
  constructor(status) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** Returns the parsed JSON body, or throws HttpError on a status outside 2xx. */
export async function getJson(url, { fetch = globalThis.fetch } = {}) {
  const response = await fetch(url);
  if (!response.ok) throw new HttpError(response.status);
  return response.json();
}
