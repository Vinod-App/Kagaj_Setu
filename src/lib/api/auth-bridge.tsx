"use client";

/* ══════════════════════════════════════════════════════════════
   AuthBridge — connects the backend cookie session to the
   preserved app shell state + client-side idle watchdog.

   Security model (Phase 3):
   • The SERVER enforces the 30-minute (1800 s) idle timeout on every
     request and revokes the session row in D1 (SESSION_IDLE_EXPIRED).
   • This bridge adds a matching client timer so the user is visibly
     signed out at 30 minutes even before another API call is made,
     redirects to the login screen, and shows the exact message:
       “Your session expired due to 30 minutes of inactivity.
         Please log in again.”
   • Only GENUINE user input (pointer, key, touch, scroll, wheel)
     resets the timer and sends a throttled heartbeat to
     POST /api/v1/auth/activity. Background polling never touches it,
     so leaving a dashboard open cannot keep the session alive.
   • Activity / logout are synchronised across tabs via
     BroadcastChannel (with a localStorage fallback), so every tab
     expires together.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useRef } from "react";
import { useApp } from "@/arena/lib/app";
import {
  IDLE_TIMEOUT_MESSAGE,
  IDLE_TIMEOUT_SECONDS,
  setAuthNotice,
  useAuthStore,
} from "@/lib/api/auth-store";

const ACTIVITY_EVENTS = ["pointerdown", "mousedown", "keydown", "touchstart", "scroll", "wheel"] as const;
const CHANNEL_NAME = "ks-auth-sync";
const ACTIVITY_KEY = "ks-activity-at";
const PING_THROTTLE_MS = 15_000;
const LAST_ACTIVITY_KEY = "ks-last-activity";

function readLastActivity(): number {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeLastActivity(at: number): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(at));
  } catch {
    /* storage unavailable */
  }
}

export function AuthBridge() {
  const { setLoggedIn, navigate } = useApp();
  const restore = useAuthStore((s) => s.restore);
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const idleSeconds = useAuthStore((s) => s.idleTimeoutSeconds);
  const ran = useRef(false);
  const expiryHandling = useRef(false);

  /* ── initial session restore ─────────────────────────────────── */
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    let alive = true;
    restore().then((ok) => {
      if (!alive) return;
      /* correct the optimistic shell state in both directions */
      setLoggedIn(ok);
    });
    return () => {
      alive = false;
    };
  }, [restore, setLoggedIn]);

  /* ── shared expiry handler + cross-tab sync ──────────────────── */
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      channel = null;
    }

    const expireToLogin = (message: string, broadcast: boolean) => {
      if (expiryHandling.current) return;
      expiryHandling.current = true;
      const store = useAuthStore.getState();
      const hadSession = store.status === "authenticated" || Boolean(store.user);
      store.clearSessionLocal();
      setLoggedIn(false);
      setAuthNotice(message);
      writeLastActivity(0);
      if (broadcast) {
        try {
          channel?.postMessage({ type: "logout", reason: "idle", message });
        } catch {
          /* ignore */
        }
      }
      if (hadSession) {
        /* Fire-and-forget server logout so the session row in D1 is
           revoked immediately, even if the timer fired first. The call
           is marked to never re-trigger the expiry handlers. */
        void store.logout().catch(() => undefined);
      }
      navigate("/auth?notice=idle");
      window.setTimeout(() => {
        expiryHandling.current = false;
      }, 1500);
    };

    /* 401 interceptors from the API client */
    const onUnauthorized = () => {
      const store = useAuthStore.getState();
      store.clearSessionLocal();
      setLoggedIn(false);
      writeLastActivity(0);
      try {
        channel?.postMessage({ type: "logout", reason: "unauthorized" });
      } catch {
        /* ignore */
      }
    };
    const onSessionExpired = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      expireToLogin(detail?.message || IDLE_TIMEOUT_MESSAGE, true);
    };

    window.addEventListener("ks:unauthorized", onUnauthorized);
    window.addEventListener("ks:session-expired", onSessionExpired as EventListener);

    /* Cross-tab messages */
    const onChannelMessage = (event: MessageEvent) => {
      const msg = event.data as { type?: string; at?: number; reason?: string; message?: string } | null;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "activity" && typeof msg.at === "number") {
        if (msg.at > readLastActivity()) writeLastActivity(msg.at);
        return;
      }
      if (msg.type === "logout") {
        const store = useAuthStore.getState();
        store.clearSessionLocal();
        setLoggedIn(false);
        writeLastActivity(0);
        if (msg.reason === "idle") {
          setAuthNotice(msg.message || IDLE_TIMEOUT_MESSAGE);
          navigate("/auth?notice=idle");
        }
      }
    };
    if (channel) channel.addEventListener("message", onChannelMessage);

    /* localStorage fallback: activity updates and explicit logout marker */
    const onStorage = (event: StorageEvent) => {
      if (event.key === "ks-auth-logout") {
        const store = useAuthStore.getState();
        store.clearSessionLocal();
        setLoggedIn(false);
        writeLastActivity(0);
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("ks:unauthorized", onUnauthorized);
      window.removeEventListener("ks:session-expired", onSessionExpired as EventListener);
      window.removeEventListener("storage", onStorage);
      if (channel) {
        channel.removeEventListener("message", onChannelMessage);
        channel.close();
      }
    };
  }, [navigate, setLoggedIn]);

  /* ── idle watchdog (active only while signed in) ─────────────── */
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    const limitMs = Math.max(5, idleSeconds || IDLE_TIMEOUT_SECONDS) * 1000;

    let lastActivityAt = Date.now();
    let lastPingAt = 0;
    let pingTimer: number | null = null;
    let stopped = false;
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      channel = null;
    }

    writeLastActivity(lastActivityAt);

    const sendPing = () => {
      if (stopped) return;
      const now = Date.now();
      if (now - lastPingAt < PING_THROTTLE_MS) return;
      lastPingAt = now;
      /* Heartbeat is a genuine-activity signal; mark it so a transient
         failure never logs the user out through the 401 interceptor. */
      void useAuthStore
        .getState()
        .activityPing()
        .catch(() => undefined);
    };

    const markActivity = (at: number, fromOtherTab: boolean) => {
      const now = Date.now();
      const ts = Math.min(at, now);
      if (ts <= lastActivityAt) return;
      lastActivityAt = ts;
      writeLastActivity(ts);
      if (fromOtherTab) return;
      const sincePing = now - lastPingAt;
      if (sincePing >= PING_THROTTLE_MS) {
        sendPing();
      } else if (pingTimer === null) {
        /* Leading-edge throttle: send a follow-up ping shortly after
           the quietest allowed interval so the server clock keeps up
           with rapid interactions without hammering the API. */
        pingTimer = window.setTimeout(() => {
          pingTimer = null;
          sendPing();
        }, Math.max(250, PING_THROTTLE_MS - sincePing));
      }
      try {
        channel?.postMessage({ type: "activity", at: ts });
      } catch {
        /* ignore */
      }
      try {
        localStorage.setItem(ACTIVITY_KEY, String(ts));
      } catch {
        /* ignore */
      }
    };

    const onActivity = () => {
      /* Do not count synthetic events generated while the tab is hidden. */
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      markActivity(Date.now(), false);
    };

    const onStorageActivity = (event: StorageEvent) => {
      if (event.key !== ACTIVITY_KEY || !event.newValue) return;
      const at = Number(event.newValue);
      if (Number.isFinite(at)) markActivity(at, true);
    };

    /* Periodic cross-tab / reload sync: adopt the newest local timestamp
       written by another tab, never let it go backwards. */
    const syncFromStorage = () => {
      const stored = readLastActivity();
      if (stored > lastActivityAt) markActivity(stored, true);
    };

    const checkExpiry = () => {
      if (stopped) return;
      const now = Date.now();
      const synced = readLastActivity();
      if (synced > lastActivityAt) lastActivityAt = synced;
      if (now - lastActivityAt >= limitMs) {
        stopped = true;
        const store = useAuthStore.getState();
        store.clearSessionLocal();
        setLoggedIn(false);
        setAuthNotice(IDLE_TIMEOUT_MESSAGE);
        writeLastActivity(0);
        try {
          channel?.postMessage({ type: "logout", reason: "idle", message: IDLE_TIMEOUT_MESSAGE });
        } catch {
          /* ignore */
        }
        /* Revoke the session row server-side immediately. */
        void store.logout().catch(() => undefined);
        navigate("/auth?notice=idle");
      }
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, onActivity, { passive: true, capture: true });
    }
    window.addEventListener("storage", onStorageActivity);
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      /* Returning to a hidden tab is NOT activity — check whether the
         idle window already elapsed while away. */
      syncFromStorage();
      checkExpiry();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = window.setInterval(() => {
      syncFromStorage();
      checkExpiry();
    }, 1000);

    return () => {
      stopped = true;
      window.clearInterval(tick);
      if (pingTimer !== null) window.clearTimeout(pingTimer);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, onActivity, { capture: true });
      }
      window.removeEventListener("storage", onStorageActivity);
      document.removeEventListener("visibilitychange", onVisibility);
      try {
        channel?.close();
      } catch {
        /* ignore */
      }
    };
  }, [status, userId, idleSeconds, navigate, setLoggedIn]);

  return null;
}
