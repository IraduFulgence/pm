/** Where the backend runs. Set NEXT_PUBLIC_API_URL for anything but local development. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "https://pm-gfs1.onrender.com/api/").replace(/\/+$/, "");

/** `status` is 0 when the server couldn't be reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface Credentials {
  token: string;
  /** The organization a super admin has opened */
  orgId: string | null;
}

let credentials: Credentials | null = null;
let onSignedOut = () => {};

export const setCredentials = (next: Credentials | null) => {
  credentials = next;
};

/** Called when the server no longer accepts the token. */
export const onUnauthorized = (handler: () => void) => {
  onSignedOut = handler;
};

interface Options {
  /** Finish the request even if the page closes. */
  keepalive?: boolean;
  /** Ask as the platform, even while a super admin has an organization open. */
  platform?: boolean;
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function request<T>(method: Method, path: string, body?: unknown, { keepalive, platform }: Options = {}): Promise<T> {
  const used = credentials;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (used) headers.Authorization = `Bearer ${used.token}`;
  if (used?.orgId && !platform) headers["X-Org-Id"] = used.orgId;

  let response: Response;
  try {
    response = await fetch(API_URL + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  const data: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (response.ok) return data as T;

  // A late answer to an earlier session must not end the current one
  if (response.status === 401 && used && used === credentials) onSignedOut();
  throw new ApiError(response.status, messageFrom(data) ?? "Something went wrong on the server. Try again.");
}

/** Nest answers with one message, or a list of them for invalid input. */
function messageFrom(data: unknown): string | undefined {
  const message = (data as { message?: string | string[] } | undefined)?.message;
  const text = Array.isArray(message) ? message[0] : message;
  if (!text || text === "Internal server error") return undefined;
  return text[0]!.toUpperCase() + text.slice(1);
}

export const api = {
  get: <T>(path: string, options?: Options) => request<T>("GET", path, undefined, options),
  post: <T = void>(path: string, body?: unknown, options?: Options) => request<T>("POST", path, body, options),
  patch: <T = void>(path: string, body: unknown, options?: Options) => request<T>("PATCH", path, body, options),
  delete: (path: string, options?: Options) => request<void>("DELETE", path, undefined, options),
};
