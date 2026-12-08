export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public requestId?: string,
  ) {
    super(message);
  }
}
let csrfToken = "";
let generation = 0;
const pendingKeys = new Map<string, string>();
export function setCsrf(token: string, nextGeneration = 0) {
  if (csrfToken !== token || generation !== nextGeneration) pendingKeys.clear();
  csrfToken = token;
  generation = nextGeneration;
}
export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const signature = `${generation}:${method}:${path}:${JSON.stringify(body)}`;
  const key = pendingKeys.get(signature) ?? crypto.randomUUID();
  if (method !== "GET") pendingKeys.set(signature, key);
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(method !== "GET"
          ? {
              "X-CSRF-Token": csrfToken,
              "Idempotency-Key": key,
              "X-Workspace-Generation": String(generation),
            }
          : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK",
      "The connection was interrupted. Try the same action again; your retry is protected.",
    );
  }
  const data = await response.json();
  if (response.ok || response.status < 500) pendingKeys.delete(signature);
  if (!response.ok)
    throw new ApiError(
      response.status,
      data.code,
      data.message,
      data.requestId,
    );
  return data as T;
}
