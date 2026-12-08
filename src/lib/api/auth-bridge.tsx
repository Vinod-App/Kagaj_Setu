"use client";

/* ══════════════════════════════════════════════════════════════
   AuthBridge — connects the backend cookie session to the
   preserved app shell state.

   On mount it validates the HTTP-only session cookie against
   /api/v1/auth/me and flips the shell's `loggedIn` flag so the
   navbar reflects the real authentication state after reloads.
   It also listens for `ks:unauthorized` (401 interceptor) so an
   expired session immediately logs the shell out.
   Renders nothing.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useRef } from "react";
import { useApp } from "@/arena/lib/app";
import { useAuthStore } from "@/lib/api/auth-store";

export function AuthBridge() {
  const { setLoggedIn } = useApp();
  const restore = useAuthStore((s) => s.restore);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    let alive = true;
    restore().then((ok) => {
      if (!alive) return;
      /* correct the optimistic shell state in both directions */
      setLoggedIn(ok);
    });

    /* Session expired mid-use (client 401 interceptor) */
    const onUnauthorized = () => setLoggedIn(false);
    window.addEventListener("ks:unauthorized", onUnauthorized);
    return () => {
      alive = false;
      window.removeEventListener("ks:unauthorized", onUnauthorized);
    };
  }, [restore, setLoggedIn]);

  return null;
}
