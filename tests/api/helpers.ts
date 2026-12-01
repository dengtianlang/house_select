export function apiRequest(
  path: string,
  init: RequestInit = {},
): Request {
  return new Request(`http://localhost${path}`, init);
}

export function jsonRequest(
  path: string,
  method: "POST" | "PATCH" | "PUT",
  body: unknown,
): Request {
  return apiRequest(path, {
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

export async function responseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}
