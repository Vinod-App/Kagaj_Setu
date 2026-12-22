/* ═══════════════════════════════════════════════════════════════
   eKagajSetu API — shared types
   Structural (runtime-agnostic) definitions of the Cloudflare
   D1 (database) and R2 (object storage) client APIs so the exact
   same Hono application code runs:
     • locally under Bun  (src/adapters/d1-local.ts, r2-local.ts)
     • on Cloudflare Workers (real bindings via c.env.DB / c.env.BUCKET)
   ═══════════════════════════════════════════════════════════════ */

/* ── Environment bindings (Cloudflare Workers `env`) ─────────── */
/** Minimal structural type for the PdfBridgeContainer DO namespace. */
export interface PdfBridgeNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}

export interface Env {
  /** D1 database binding (Cloudflare) or D1Local adapter (Bun). */
  DB: D1Database;
  /** R2 bucket binding (Cloudflare) or R2Local adapter (Bun). */
  BUCKET: R2Bucket;
  /** 'development' | 'production' — gates seeding + sandbox payment verify. */
  ENVIRONMENT?: string;
  /** API version tag, defaults to 'v1'. */
  API_VERSION?: string;
  /** Comma separated CORS origins, '*' in development. */
  CORS_ORIGINS?: string;
  /** Session lifetime in hours (default 168). */
  SESSION_TTL_HOURS?: string;
  /** Idle inactivity timeout in seconds (default and production value: 180). */
  SESSION_IDLE_TIMEOUT_SECONDS?: string;
  /** Set to "true" to require TOTP MFA for every staff/admin login. */
  REQUIRE_STAFF_MFA?: string;
  /** PBKDF2-SHA256 iterations for password hashing (default 100000). */
  PBKDF2_ITERATIONS?: string;
  /** debug | info | warn | error (default info). */
  LOG_LEVEL?: string;

  /* ── Phase 2: authentication & security ─────────────────────── */
  /** One-time secret required by POST /auth/bootstrap (SUPER ADMIN setup). */
  BOOTSTRAP_TOKEN?: string;
  /* ── Phase 8: PDF bridge (Workers deployments without a local
     process runtime route PDF rendering to an HTTPS bridge that
     runs the same WeasyPrint pipeline on a container host). */
  PDF_BRIDGE_URL?: string;
  PDF_BRIDGE_TOKEN?: string;
  /** Cloudflare Containers bridge binding (Workers Paid only):
   *  Durable Object namespace for PdfBridgeContainer. When present,
   *  PDF requests route to the container instance instead of an
   *  external HTTPS bridge URL. Absent on the Free plan. */
  PDF_BRIDGE?: PdfBridgeNamespace;
  /** Mobile OTP lifetime in seconds (default 300). */
  OTP_TTL_SECONDS?: string;
  /** Wrong OTP attempts allowed per code (default 5). */
  OTP_MAX_ATTEMPTS?: string;
  /** Failed password logins before lockout (default 5). */
  LOGIN_MAX_FAILURES?: string;
  /** Login lockout window in minutes (default 15). */
  LOGIN_LOCKOUT_MINUTES?: string;
  /** Password reset token lifetime in minutes (default 60). */
  PASSWORD_RESET_TTL_MINUTES?: string;
  /** Concurrent active sessions per user (default 10). */
  MAX_SESSIONS_PER_USER?: string;
  /** auto | true | false — Secure attribute for auth cookies (default auto). */
  COOKIE_SECURE?: string;
  /** Lax | None | Strict — SameSite attribute (default: auto = None when Secure, else Lax). */
  COOKIE_SAMESITE?: string;

  /* ── Phase 6: payment gateway bootstrap (optional env fallback;
       the payment_gateways DB table is the primary configuration,
       admin-editable — env values only pre-fill missing keys) ──── */
  /** eSewa ePay v2 product code + secret key (HMAC-SHA256). */
  ESEWA_PRODUCT_CODE?: string;
  ESEWA_SECRET_KEY?: string;
  /** Khalti ePayment v2 secret key (test… in sandbox, live… in prod). */
  KHALTI_SECRET_KEY?: string;
  /** ConnectIPS merchant credentials. */
  CONNECTIPS_MERCHANT_ID?: string;
  CONNECTIPS_APP_ID?: string;
  /** IME Pay API key. */
  IMEPAY_API_KEY?: string;
  /** Public base URL of THIS API (gateway return/callback URLs). */
  PUBLIC_BASE_URL?: string;
  /** Frontend origin for gateway redirects (default same-origin). */
  FRONTEND_URL?: string;

  /* ── Auth: Google OAuth 2.0 (real sign-in) ── */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Full callback URL, e.g. https://<domain>/api/v1/auth/oauth/google/callback */
  GOOGLE_REDIRECT_URI?: string;

  /* ── Auth: SMS OTP provider (real delivery) ── */
  SMS_PROVIDER?: string; // 'none' | 'log' | 'sparrow' | 'aakash'
  SMS_API_TOKEN?: string;
  SMS_SENDER_ID?: string;
  SMS_API_BASE_URL?: string; // optional override

  /* ── Auth: email delivery (password reset / verification) ── */
  EMAIL_PROVIDER?: string; // 'none' | 'log' | 'resend'
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string;
  APP_BASE_URL?: string; // public frontend base URL for reset links
}

/* ── D1 prepared-statement API (structural subset) ───────────── */
export interface D1Meta {
  changes: number;
  last_row_id: number;
  duration: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: true;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
  raw<T = unknown[]>(): Promise<T[]>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<void>;
}

/* ── R2 object storage API (structural subset) ───────────────── */
export interface R2HTTPMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
}

export interface R2Object {
  key: string;
  size: number;
  uploaded: Date;
  etag?: string;
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
}

export interface R2ObjectBody extends R2Object {
  body: ReadableStream;
}

export interface R2ListOptions {
  limit?: number;
  prefix?: string;
  cursor?: string;
}

export interface R2Objects {
  objects: R2Object[];
  truncated: boolean;
  cursor?: string;
}

export interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
}

export interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ReadableStream | string | Blob | AsyncIterable<unknown>,
    options?: R2PutOptions
  ): Promise<R2Object>;
  get(key: string): Promise<R2ObjectBody | null>;
  head(key: string): Promise<R2Object | null>;
  delete(key: string): Promise<void>;
  list(options?: R2ListOptions): Promise<R2Objects>;
}

/* ── Domain types shared across the app ──────────────────────── */
/** Bilingual pair used throughout eKagajSetu content. */
export interface Bi {
  en: string;
  ne: string;
}

/** How the current request authenticated (drives CSRF enforcement). */
export type AuthVia = 'bearer' | 'cookie';

/** Staff (non-customer) role slugs used by Phase 2 RBAC. */
export const STAFF_ROLES = [
  'super_admin',
  'admin',
  'manager',
  'technician',
  'accountant',
  'document_specialist',
  'support',
  'sub_user'
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

/** Account types offered during onboarding. */
export const ACCOUNT_TYPES = [
  'individual',
  'company',
  'lawyer',
  'consultant',
  'accountant',
  'professional_service'
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Authenticated user attached to the Hono context by requireAuth. */
export interface AuthUser {
  id: string;
  email: string | null;
  full_name: string;
  status: string;
  sessionId: string;
  roles: string[];
  /** Effective permission slugs (role grants ∪ direct grants). */
  permissions: string[];
  /** Modules explicitly denied to this user (deny-list wins). */
  restrictedModules: string[];
  accountType: string;
  mustChangePassword: boolean;
  /** Whether this session completed MFA (when the account has TOTP enabled). */
  mfaVerified?: boolean;
  mfaEnabled?: boolean;
  /** Whether the account uses TOTP MFA (staff accounts). */
  /** Set by requireAuth: how the session token was presented. */
  authVia: AuthVia;
}

/** Pagination meta block returned in every list envelope. */
export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

/** Hono environment: Workers bindings + request-scoped variables. */
export type AppEnv = {
  Bindings: Env;
  Variables: {
    requestId: string;
    user?: AuthUser;
    authVia?: AuthVia;
  };
};
