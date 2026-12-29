/* ══════════════════════════════════════════════════════════════
   eKagajSetu — authentication state (Phase 2: cookie sessions)

   The session lives in an HTTP-only cookie set by the API — nothing
   is persisted in localStorage. This store mirrors /api/v1/auth/*
   and exposes every flow the preserved Auth screen needs:
   login (email|phone + password), passwordless phone OTP (login and
   registration), email verification, forgot/reset/change password,
   session management and profile updates.

   A non-credential "session hint" (ks-session-hint) lets the shell
   render the logged-in navbar optimistically on reload while
   <AuthBridge> validates the real cookie against /auth/me.
   ══════════════════════════════════════════════════════════════ */
import { create } from "zustand";
import { api, ApiError } from "./client";

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  locale: string;
  account_type: AccountTypeSlug;
  status: string;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  roles?: string[];
}

export type AccountTypeSlug =
  | "individual"
  | "company"
  | "lawyer"
  | "consultant"
  | "accountant"
  | "professional_service";

export const ACCOUNT_TYPE_OPTIONS: { slug: AccountTypeSlug; en: string; ne: string; descEn: string; descNe: string }[] = [
  { slug: "individual", en: "Individual", ne: "व्यक्तिगत", descEn: "Personal documents & filings", descNe: "व्यक्तिगत कागजात तथा निवेदन" },
  { slug: "company", en: "Company", ne: "कम्पनी", descEn: "Company registrations & compliance", descNe: "कम्पनी दर्ता तथा अनुपालन" },
  { slug: "lawyer", en: "Lawyer", ne: "अधिवक्ता", descEn: "Court documents & legal practice", descNe: "अदालती कागजात तथा कानुनी अभ्यास" },
  { slug: "consultant", en: "Consultant", ne: "परामर्शदाता", descEn: "Client work across offices", descNe: "ग्राहक कार्य, सबै कार्यालय" },
  { slug: "accountant", en: "Accountant", ne: "लेखापाल", descEn: "Tax filings & financial docs", descNe: "कर तथा वित्तीय कागजात" },
  { slug: "professional_service", en: "Professional", ne: "पेशेवर सेवा", descEn: "Any professional service firm", descNe: "कुनै पनि पेशेवर सेवा" },
];

export type AuthStatus = "idle" | "loading" | "authenticated" | "unauthenticated";

interface MeResponse {
  user: AuthUser;
  roles: string[];
  permissions: string[];
  restricted_modules: string[];
  active_sessions: number;
  is_staff: boolean;
  mfa_enabled?: boolean;
  mfa_recovery_codes_remaining?: number;
  mfa_required?: boolean;
  idle_timeout_seconds?: number;
}

export interface SessionRow {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  last_activity_at?: string | null;
  expires_at: string;
  mfa_verified?: boolean;
  current: boolean;
}

export interface LoginResult {
  user: AuthUser | null;
  mfaRequired: boolean;
  mfaToken?: string;
}

export interface MfaSetupResult {
  secret: string;
  otpauth_uri: string;
  issuer?: string;
  note?: string;
}

export interface MfaStatus {
  enabled: boolean;
  enrolled_at: string | null;
  recovery_codes_remaining: number;
  required_for_staff: boolean;
}

export const IDLE_TIMEOUT_SECONDS = 1800;
export const IDLE_TIMEOUT_MESSAGE =
  "Your session expired due to 30 minutes of inactivity. Please log in again.";

export interface OtpRequestResult {
  purpose: "login" | "registration";
  expires_in: number;
  dev_otp_code?: string;
}

interface AuthState {
  user: AuthUser | null;
  roles: string[];
  permissions: string[];
  restrictedModules: string[];
  status: AuthStatus;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  mfaRecoveryCodesRemaining: number;
  idleTimeoutSeconds: number;

  /* helpers */
  isStaff: () => boolean;
  hasRole: (role: string) => boolean;
  can: (permission: string) => boolean;

  /* flows */
  /** portal: which entrance the sign-in came from — "public" (navbar
   *  Login button, visitors only; staff accounts are refused there) or
   *  "office" (footer Office Admin button, staff only). Omitted keeps
   *  legacy ungated behaviour for scripts/tests. */
  login: (identifier: string, password: string, portal?: "public" | "office") => Promise<LoginResult>;
  verifyMfa: (mfaToken: string, code: string) => Promise<AuthUser>;
  register: (input: {
    email: string;
    password: string;
    full_name: string;
    account_type?: AccountTypeSlug;
    phone?: string;
  }) => Promise<{ user: AuthUser; dev_verification_token?: string }>;
  requestOtp: (phone: string) => Promise<OtpRequestResult>;
  verifyOtp: (
    phone: string,
    code: string,
    portal?: "public" | "office",
  ) => Promise<{
    authenticated: boolean;
    user?: AuthUser;
    registration_token?: string;
    mfaRequired?: boolean;
    mfaToken?: string;
  }>;
  completePhoneRegistration: (input: {
    phone: string;
    registration_token: string;
    full_name: string;
    account_type?: AccountTypeSlug;
  }) => Promise<AuthUser>;
  verifyEmail: (token: string) => Promise<void>;
  exchangeOAuth: (code: string) => Promise<LoginResult>;
  resendVerification: () => Promise<{ sent: boolean; dev_verification_token?: string }>;
  forgotPassword: (identifier: string) => Promise<{ message: string; dev_reset_token?: string }>;
  resetPassword: (token: string, newPassword: string) => Promise<void>;
  changePassword: (currentPassword: string | undefined, newPassword: string) => Promise<void>;
  updateProfile: (patch: {
    full_name?: string;
    phone?: string | null;
    locale?: "en" | "ne";
    account_type?: AccountTypeSlug;
  }) => Promise<AuthUser>;
  sessions: () => Promise<SessionRow[]>;
  revokeSession: (id: string) => Promise<void>;
  /* MFA (TOTP) management */
  mfaStatus: () => Promise<MfaStatus>;
  mfaSetup: () => Promise<MfaSetupResult>;
  mfaEnable: (code: string) => Promise<{ recovery_codes: string[] }>;
  mfaDisable: (password: string | undefined, code: string) => Promise<void>;
  /* idle-timeout heartbeat (genuine activity only) */
  activityPing: () => Promise<void>;
  /* local-only session clear (idle expiry / cross-tab logout) */
  clearSessionLocal: () => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refresh: () => Promise<boolean>;
  restore: () => Promise<boolean>;
}

const AUTH_NOTICE_KEY = "ks-auth-notice";

/** Store a one-shot notice (e.g. the exact idle-expiry message) shown on
 *  the login screen. Session-scoped, never a credential. */
export function setAuthNotice(message: string): void {
  try {
    sessionStorage.setItem(AUTH_NOTICE_KEY, message);
  } catch {
    /* storage unavailable */
  }
}

export function peekAuthNotice(): string {
  try {
    return sessionStorage.getItem(AUTH_NOTICE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function clearAuthNotice(): void {
  try {
    sessionStorage.removeItem(AUTH_NOTICE_KEY);
  } catch {
    /* storage unavailable */
  }
}

const SESSION_HINT_KEY = "ks-session-hint";

function setSessionHint(present: boolean): void {
  try {
    if (present) localStorage.setItem(SESSION_HINT_KEY, "1");
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

async function hydrateMe(): Promise<MeResponse> {
  const { data } = await api.get<MeResponse>("/auth/me");
  return data;
}

function applyMe(set: (partial: Partial<AuthState>) => void, me: MeResponse): MeResponse {
  const idleSeconds =
    typeof me.idle_timeout_seconds === "number" && me.idle_timeout_seconds >= 5
      ? me.idle_timeout_seconds
      : IDLE_TIMEOUT_SECONDS;
  set({
    user: me.user,
    /* the live /auth/me payload nests the role list on the user object
       (user.roles) — fall back to it so state.roles is always a string[] */
    roles: me.roles ?? me.user.roles ?? [],
    permissions: me.permissions,
    restrictedModules: me.restricted_modules,
    status: "authenticated",
    mfaEnabled: me.mfa_enabled === true,
    mfaRequired: me.mfa_required === true,
    mfaRecoveryCodesRemaining: me.mfa_recovery_codes_remaining ?? 0,
    idleTimeoutSeconds: idleSeconds,
  });
  setSessionHint(true);
  return me;
}

const CLEARED_SESSION = {
  user: null,
  roles: [] as string[],
  permissions: [] as string[],
  restrictedModules: [] as string[],
  status: "unauthenticated" as AuthStatus,
  mfaEnabled: false,
  mfaRequired: false,
  mfaRecoveryCodesRemaining: 0,
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  roles: [],
  permissions: [],
  restrictedModules: [],
  status: "idle",
  mfaEnabled: false,
  mfaRequired: false,
  mfaRecoveryCodesRemaining: 0,
  idleTimeoutSeconds: IDLE_TIMEOUT_SECONDS,

  isStaff: () => get().roles.some((r) => r !== "customer"),
  hasRole: (role) => get().roles.includes(role),
  can: (permission) => get().permissions.includes(permission) || get().roles.includes("super_admin"),

  login: async (identifier, password, portal) => {
    set({ status: "loading" });
    try {
      const { data } = await api.post<{
        authenticated?: boolean;
        mfa_required?: boolean;
        mfa_token?: string;
        expires_in?: number;
      }>("/auth/login", { identifier: identifier.trim(), password, portal });
      if (data?.mfa_required && data.mfa_token) {
        set({ ...CLEARED_SESSION, status: "unauthenticated" });
        setSessionHint(false);
        return { user: null, mfaRequired: true, mfaToken: data.mfa_token };
      }
      const me = await hydrateMe();
      applyMe(set, me);
      return { user: me.user, mfaRequired: false };
    } catch (e) {
      set({ ...CLEARED_SESSION });
      setSessionHint(false);
      throw e;
    }
  },

  verifyMfa: async (mfaToken, code) => {
    set({ status: "loading" });
    try {
      await api.post("/auth/mfa/verify", { mfa_token: mfaToken.trim(), code: code.trim() });
      const me = await hydrateMe();
      applyMe(set, me);
      return me.user;
    } catch (e) {
      set({ ...CLEARED_SESSION });
      setSessionHint(false);
      throw e;
    }
  },

  register: async (input) => {
    set({ status: "loading" });
    try {
      const { data } = await api.post<{ user: AuthUser; dev_verification_token?: string }>(
        "/auth/register",
        {
          email: input.email.trim(),
          password: input.password,
          full_name: input.full_name.trim(),
          phone: input.phone,
          account_type: input.account_type ?? "individual",
        },
      );
      const me = await hydrateMe();
      applyMe(set, me);
      return { user: me.user, dev_verification_token: data.dev_verification_token };
    } catch (e) {
      set({ ...CLEARED_SESSION });
      setSessionHint(false);
      throw e;
    }
  },

  requestOtp: async (phone) => {
    const { data } = await api.post<OtpRequestResult>("/auth/otp/request", { phone });
    return data;
  },

  verifyOtp: async (phone, code, portal) => {
    const { data } = await api.post<{
      authenticated: boolean;
      user?: AuthUser;
      registration_token?: string;
      mfa_required?: boolean;
      mfa_token?: string;
    }>("/auth/otp/verify", { phone, code, portal });
    if (data.mfa_required && data.mfa_token) {
      set({ ...CLEARED_SESSION });
      setSessionHint(false);
      return { authenticated: false, mfaRequired: true, mfaToken: data.mfa_token };
    }
    if (data.authenticated) {
      const me = await hydrateMe();
      applyMe(set, me);
      return { authenticated: true, user: me.user };
    }
    return { authenticated: false, registration_token: data.registration_token };
  },

  completePhoneRegistration: async (input) => {
    set({ status: "loading" });
    try {
      await api.post("/auth/register", {
        phone: input.phone,
        registration_token: input.registration_token,
        full_name: input.full_name.trim(),
        account_type: input.account_type ?? "individual",
      });
      const me = await hydrateMe();
      applyMe(set, me);
      return me.user;
    } catch (e) {
      set({ ...CLEARED_SESSION });
      setSessionHint(false);
      throw e;
    }
  },

  exchangeOAuth: async (code) => {
    set({ status: "loading" });
    try {
      const { data } = await api.post<{
        authenticated?: boolean;
        mfa_required?: boolean;
        mfa_token?: string;
      }>("/auth/oauth/google/exchange", { code: code.trim() });
      if (data?.mfa_required && data.mfa_token) {
        set({ ...CLEARED_SESSION, status: "unauthenticated" });
        setSessionHint(false);
        return { user: null, mfaRequired: true, mfaToken: data.mfa_token };
      }
      const me = await hydrateMe();
      applyMe(set, me);
      return { user: me.user, mfaRequired: false };
    } catch (e) {
      set({ ...CLEARED_SESSION });
      setSessionHint(false);
      throw e;
    }
  },

  verifyEmail: async (token) => {
    await api.post("/auth/verify-email", { token: token.trim() });
    await get().refresh();
  },

  resendVerification: async () => {
    const { data } = await api.post<{ sent: boolean; dev_verification_token?: string }>(
      "/auth/resend-verification",
    );
    return data;
  },

  forgotPassword: async (identifier) => {
    const { data } = await api.post<{ message: string; dev_reset_token?: string }>(
      "/auth/forgot-password",
      { identifier: identifier.trim() },
    );
    return data;
  },

  resetPassword: async (token, newPassword) => {
    await api.post("/auth/reset-password", { token: token.trim(), new_password: newPassword });
  },

  changePassword: async (currentPassword, newPassword) => {
    await api.post("/auth/change-password", {
      ...(currentPassword ? { current_password: currentPassword } : {}),
      new_password: newPassword,
    });
    await get().refresh();
  },

  updateProfile: async (patch) => {
    const { data } = await api.patch<{ user: AuthUser }>("/auth/me", patch);
    set({ user: data.user });
    return data.user;
  },

  sessions: async () => {
    const { data } = await api.get<SessionRow[]>("/auth/sessions");
    return data;
  },

  revokeSession: async (id) => {
    await api.del(`/auth/sessions/${id}`);
  },

  mfaStatus: async () => {
    const { data } = await api.get<MfaStatus>("/auth/mfa/status", undefined, { background: true });
    return data;
  },

  mfaSetup: async () => {
    const { data } = await api.post<MfaSetupResult>("/auth/mfa/setup");
    return data;
  },

  mfaEnable: async (code) => {
    const { data } = await api.post<{ enabled: boolean; recovery_codes: string[] }>("/auth/mfa/enable", {
      code: code.trim(),
    });
    await get().refresh();
    return { recovery_codes: data.recovery_codes ?? [] };
  },

  mfaDisable: async (password, code) => {
    await api.post("/auth/mfa/disable", {
      ...(password ? { password } : {}),
      code: code.trim(),
    }, { skipUnauthorizedEvent: true });
    await get().refresh();
  },

  activityPing: async () => {
    await api.post("/auth/activity", undefined, { skipUnauthorizedEvent: true });
  },

  clearSessionLocal: () => {
    setSessionHint(false);
    set({ ...CLEARED_SESSION, status: "unauthenticated" });
  },

  logout: async () => {
    setSessionHint(false);
    set({ ...CLEARED_SESSION });
    try {
      await api.post("/auth/logout", undefined, { skipUnauthorizedEvent: true });
    } catch {
      /* best-effort — cookie already cleared server-side or expired */
    }
  },

  logoutAll: async () => {
    setSessionHint(false);
    set({ ...CLEARED_SESSION });
    try {
      await api.post("/auth/logout-all", undefined, { skipUnauthorizedEvent: true });
    } catch {
      /* best-effort */
    }
  },

  refresh: async () => {
    try {
      const me = await hydrateMe();
      applyMe(set, me);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) return false;
      setSessionHint(false);
      set({ ...CLEARED_SESSION });
      return false;
    }
  },

  restore: async () => {
    set({ status: "loading" });
    try {
      /* /auth/me is a background-safe call: it never refreshes the idle
         clock server-side. */
      const { data: me } = await api.get<MeResponse>("/auth/me", undefined, { background: true });
      applyMe(set, me);
      return true;
    } catch (e) {
      setSessionHint(false);
      set({ ...CLEARED_SESSION });
      if (e instanceof ApiError && e.status === 0) {
        // Network unreachable — keep idle so the UI can retry later.
        set({ status: "idle" });
      }
      return false;
    }
  },
}));
