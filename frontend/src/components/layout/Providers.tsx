"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import type { Settings } from "@/lib/types";
import { SESSION_KEY, restoreSession } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

const THEME_KEY = "pmk-theme";
/** Coming back to the tab loads what colleagues changed, at most this often. */
const REFRESH_AFTER = 30_000;

/** Restores the session and its data before the app renders, keeps them fresh, and applies the theme. */
export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const theme = useStore((s) => s.settings.theme);

  useEffect(() => {
    // The server knows the theme only after sign-in; this browser remembers it for the login page
    const saved = localStorage.getItem(THEME_KEY) as Settings["theme"] | null;
    if (saved) useStore.setState((s) => ({ settings: { ...s.settings, theme: saved } }));
    void restoreSession().finally(() => setReady(true));

    // Signing in or out in one tab applies to the others
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY) void restoreSession();
    };
    let refreshed = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - refreshed < REFRESH_AFTER || !useStore.getState().me) return;
      refreshed = Date.now();
      void useStore.getState().refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    if (ready) localStorage.setItem(THEME_KEY, theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme, ready]);

  if (!ready) return <Spinner />;
  return <>{children}</>;
}
