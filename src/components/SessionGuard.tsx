import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { pingTeacherServerSession, syncTeacherAuth } from "@/lib/teacher-auth-sync";
import {
  endTeacherSession,
  isPublicPath,
  isTeacherIdleExpired,
  isTeacherSessionActive,
  touchTeacherActivity,
} from "@/lib/teacher-session";

const SERVER_PING_MS = 60_000;

/**
 * Keeps the teacher login alive on activity, boots idle logouts (~15 min),
 * verifies the server cookie matches the browser session gate, and sends
 * unauthenticated users back to the login screen.
 */
export function SessionGuard() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastServerPing = useRef(0);

  useEffect(() => {
    const publicRoute = isPublicPath(pathname);

    if (!publicRoute && !isTeacherSessionActive()) {
      navigate({ to: "/login" });
      return;
    }

    if (publicRoute) return;

    let cancelled = false;
    const verifyServer = () => {
      void syncTeacherAuth().then((ok) => {
        if (cancelled || ok) return;
        navigate({ to: "/login" });
      });
    };
    window.setTimeout(verifyServer, 0);

    let raf = 0;
    const onActivity = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        touchTeacherActivity();
        const now = Date.now();
        if (now - lastServerPing.current < SERVER_PING_MS) return;
        lastServerPing.current = now;
        void pingTeacherServerSession().then((ok) => {
          if (!ok) navigate({ to: "/login" });
        });
      });
    };
    const windowEvents = ["pointerdown", "keydown", "touchstart"] as const;
    for (const ev of windowEvents) window.addEventListener(ev, onActivity, { passive: true });
    document.addEventListener("visibilitychange", onActivity);

    const tick = window.setInterval(() => {
      if (isTeacherIdleExpired()) {
        endTeacherSession();
        navigate({ to: "/login" });
        return;
      }
      void pingTeacherServerSession().then((ok) => {
        if (!ok) navigate({ to: "/login" });
      });
    }, 15_000);

    return () => {
      cancelled = true;
      if (raf) window.cancelAnimationFrame(raf);
      for (const ev of windowEvents) window.removeEventListener(ev, onActivity);
      document.removeEventListener("visibilitychange", onActivity);
      window.clearInterval(tick);
    };
  }, [navigate, pathname]);

  return null;
}
