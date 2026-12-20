/*
 * In the browser, API calls go to the relative /api/... path, which
 * next.config.ts rewrites() proxies to the backend — no CORS involved.
 * NEXT_PUBLIC_API_URL remains as an opt-in override for deployments where
 * the backend lives on another origin. Server-side, fall back to the
 * internal backend URL when no override is set.
 */
function normalizeBase(raw: string | undefined): string {
  // Empty string and trailing slashes must not produce "//api/..."
  // or silently bypass the same-origin proxy.
  return (raw ?? "").trim().replace(/\/+$/, "");
}

export const API_URL =
  normalizeBase(process.env.NEXT_PUBLIC_API_URL) ||
  (typeof window === "undefined"
    ? normalizeBase(process.env.BACKEND_INTERNAL_URL) ||
      "http://localhost:4000"
    : "");
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export interface ApiOptions {
  headers?: Record<string, string>;
}

/**
 * Every failed request throws this, so callers (and the dev console)
 * can see *which* endpoint failed and *how* — no more silent swallowing.
 * `status` is null for network-level failures (backend down, CORS block,
 * DNS, timeout). When the backend answers with its structured JSON error
 * body ({ error, code, requestId }), those fields are exposed too.
 */
export class ApiError extends Error {
  readonly method: string;
  readonly path: string;
  readonly status: number | null;
  /** The backend's `error` message, when it sent one. */
  readonly serverMessage: string | null;
  /** The backend's machine-readable error code, when it sent one. */
  readonly code: string | null;
  /** The backend's request id for log correlation, when it sent one. */
  readonly requestId: string | null;

  constructor(
    method: string,
    path: string,
    status: number | null,
    detail?: { error?: unknown; code?: unknown; requestId?: unknown },
  ) {
    const serverMessage =
      typeof detail?.error === "string" && detail.error.length > 0
        ? detail.error
        : null;
    const code =
      typeof detail?.code === "string" && detail.code.length > 0
        ? detail.code
        : null;
    const requestId =
      typeof detail?.requestId === "string" && detail.requestId.length > 0
        ? detail.requestId
        : null;
    super(
      status === null
        ? `${method} ${path} -> network error (backend unreachable?)`
        : serverMessage
          ? `${method} ${path} -> ${status}: ${serverMessage}`
          : `${method} ${path} -> ${status}`,
    );
    this.name = "ApiError";
    this.method = method;
    this.path = path;
    this.status = status;
    this.serverMessage = serverMessage;
    this.code = code;
    this.requestId = requestId;
  }
}

// Dev-only: warn once per failing endpoint so breakage is visible in the
// console instead of hiding behind mock data. Deduped per failure streak —
// a success clears the flag, so a *new* outage warns again.
const warned = new Set<string>();

function warnOnce(method: string, path: string, status: number | null): void {
  if (process.env.NODE_ENV !== "development") return;
  const key = `${method} ${path}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(
    `[NewsGarden] ${key} failed` +
      (status === null
        ? " (network error — is the backend running and the /api proxy rewrite in place?)"
        : ` (HTTP ${status})`),
  );
}

function clearWarning(method: string, path: string): void {
  warned.delete(`${method} ${path}`);
}

async function request<T>(method: "GET" | "POST" | "DELETE", path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    warnOnce(method, path, null);
    throw new ApiError(method, path, null);
  }
  if (!res.ok) {
    warnOnce(method, path, res.status);
    throw new ApiError(method, path, res.status, await readErrorDetail(res));
  }
  clearWarning(method, path);
  return res.json() as Promise<T>;
}

/** Best-effort parse of the backend's structured JSON error body. */
async function readErrorDetail(
  res: Response,
): Promise<{ error?: unknown; code?: unknown; requestId?: unknown }> {
  try {
    const text = await res.text();
    if (!text) return {};
    const body = JSON.parse(text) as Record<string, unknown>;
    return {
      error: body.error,
      code: body.code,
      requestId: body.requestId,
    };
  } catch {
    return {};
  }
}

export async function apiGet<T>(path: string, opts?: ApiOptions): Promise<T> {
  return request<T>("GET", path, {
    cache: "no-store",
    headers: opts?.headers,
    signal: AbortSignal.timeout(4000),
  });
}

export async function apiPost<T>(path: string, body?: unknown, opts?: ApiOptions): Promise<T> {
  return request<T>("POST", path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...opts?.headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
}

export async function apiDelete<T>(path: string, opts?: ApiOptions): Promise<T> {
  return request<T>("DELETE", path, {
    method: "DELETE",
    headers: opts?.headers,
    signal: AbortSignal.timeout(8000),
  });
}

/** Accepts `[...]`, `{ data: [...] }` or `{ <key>: [...] }`. */
export function unwrapList(raw: unknown, key: string): Record<string, unknown>[] {
  const o = raw as Record<string, unknown> | null;
  const list = Array.isArray(raw) ? raw : (o?.data ?? o?.[key]);
  if (!Array.isArray(list)) throw new Error("Unexpected response shape");
  return list as Record<string, unknown>[];
}

export const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
export const num = (v: unknown) => {
  if (typeof v !== "number") throw new Error("Expected number");
  return v;
};
