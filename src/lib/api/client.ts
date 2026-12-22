/* ══════════════════════════════════════════════════════════════
   eKagajSetu — centralized API client (Phase 2: cookie sessions)
   - Single base path (/api/v1) for every request
   - Sandbox gateway port injection via XTransformPort query param
   - Browser auth = HTTP-only `ks_session` cookie (never exposed to
     JavaScript; no tokens in localStorage). `credentials:
     same-origin` sends it automatically.
   - CSRF double-submit: the readable `ks_csrf` cookie is echoed in
     the X-CSRF-Token header on every mutating request.
   - Standardized envelope parsing + ApiError
   - 401 handling (session-expired event)
   - Timeouts via AbortController
   ══════════════════════════════════════════════════════════════ */

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface ApiEnvelope<T> {
  success: true;
  data: T;
  meta: PaginationMeta | null;
  requestId: string;
}

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: unknown };
  requestId: string;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/* ── Configuration ──────────────────────────────────────────── */
const API_BASE = "/api/v1";

/**
 * In this sandbox the API worker runs on its own port and is reached through
 * the gateway via `?XTransformPort=<port>`. In a production deployment
 * (Cloudflare) the worker is served from the same origin at /api/v1 — set
 * NEXT_PUBLIC_API_PORT="" to disable the gateway param.
 */
const GATEWAY_PORT = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
const REQUEST_TIMEOUT_MS = 15_000;

type QueryValue = string | number | boolean | undefined | null;
const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function buildUrl(path: string, params?: Record<string, QueryValue>): string {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
  }
  if (GATEWAY_PORT) url.searchParams.set("XTransformPort", GATEWAY_PORT);
  return `${url.pathname}${url.search}`;
}

/* ── CSRF token (double-submit cookie) ─────────────────────── */
export const CSRF_COOKIE = "ks_csrf";

export function readCsrfCookie(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${CSRF_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(CSRF_COOKIE.length + 1)) : "";
}

/* ── Core request ───────────────────────────────────────────── */
interface RequestOptions {
  params?: Record<string, QueryValue>;
  body?: unknown;
  formData?: FormData;
  timeoutMs?: number;
  /* Skip the global ks:unauthorized event for this call. Use ONLY for
     endpoints where a 401 means "bad credentials you typed" (e.g.
     change-password with a wrong current password) rather than an
     expired session — otherwise a typo logs the user out. */
  skipUnauthorizedEvent?: boolean;
  /* Marks automatic/background polling calls. The API does not refresh
     the idle-timeout clock for these requests, and the UI never counts
     their completion as genuine user activity. */
  background?: boolean;
}

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  opts: RequestOptions = {},
): Promise<{ data: T; meta: PaginationMeta | null; requestId: string }> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), opts.timeoutMs ?? REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = { Accept: "application/json" };
  if (MUTATING_METHODS.has(method)) {
    const csrf = readCsrfCookie();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.background) headers["X-Background"] = "1";

  try {
    const res = await fetch(buildUrl(path, opts.params), {
      method,
      headers,
      signal: controller.signal,
      /* 'include' is the safe superset: cookies flow on same-origin
         requests (sandbox gateway) AND on cross-origin deployments where
         CORS_ORIGINS lists this frontend (production). */
      credentials: "include",
      body: opts.formData ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      throw new ApiError(
        "BAD_RESPONSE",
        `Unexpected non-JSON response (${res.status})`,
        res.status,
      );
    }

    const json = (await res.json()) as ApiEnvelope<T> | ApiErrorBody;

    if (!res.ok || json.success === false) {
      const errBody = json as ApiErrorBody;
      const code = errBody?.error?.code ?? "UNKNOWN";
      const message = errBody?.error?.message ?? `Request failed (${res.status})`;

      // Response interceptor: session expired -> notify listeners
      // (unless the caller opted out — see RequestOptions)
      if (res.status === 401 && !opts.skipUnauthorizedEvent) {
        if (code === "SESSION_IDLE_EXPIRED") {
          /* Server-confirmed 3-minute idle expiry: AuthBridge shows the
             exact required message and redirects to the login screen. */
          window.dispatchEvent(
            new CustomEvent("ks:session-expired", {
              detail: {
                message: message || "Your session expired due to 3 minutes of inactivity. Please log in again.",
              },
            }),
          );
        } else if (code === "UNAUTHORIZED" || code === "MFA_REQUIRED") {
          window.dispatchEvent(new CustomEvent("ks:unauthorized"));
        }
      }
      throw new ApiError(code, message, res.status, errBody?.error?.details);
    }

    return { data: json.data, meta: json.meta, requestId: json.requestId };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof DOMException && e.name === "AbortError") {
      throw new ApiError("TIMEOUT", "Request timed out", 408);
    }
    throw new ApiError("NETWORK_ERROR", "Cannot reach the eKagajSetu API", 0, e);
  } finally {
    window.clearTimeout(timeout);
  }
}

/* ── Public client ──────────────────────────────────────────── */
type RequestOpts = Pick<RequestOptions, "skipUnauthorizedEvent" | "background">;

export const api = {
  get: <T>(path: string, params?: Record<string, QueryValue>, opts?: RequestOpts) =>
    request<T>("GET", path, { params, ...opts }),
  post: <T>(path: string, body?: unknown, opts?: RequestOpts) =>
    request<T>("POST", path, { body, ...opts }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOpts) => request<T>("PATCH", path, { body, ...opts }),
  put: <T>(path: string, body?: unknown, opts?: RequestOpts) => request<T>("PUT", path, { body, ...opts }),
  del: <T>(path: string, opts?: RequestOpts) => request<T>("DELETE", path, { ...opts }),
  upload: <T>(path: string, formData: FormData, opts?: RequestOpts) =>
    request<T>("POST", path, { formData, ...opts }),
};

/**
 * Absolute-in-origin URL for direct browser navigation (file downloads,
 * hosted checkout) — carries the sandbox gateway port the same way the
 * JSON client does. Use for `window.open(...)` / `window.location.href`.
 */
export function apiUrl(path: string, params?: Record<string, QueryValue>): string {
  return buildUrl(path, params);
}

/** Absolute URL for OAuth start (browser navigation, not fetch). */
export function oauthStartUrl(provider: 'google', next?: string): string {
  return buildUrl(`/auth/oauth/${provider}/start`, next ? { next } : undefined);
}
