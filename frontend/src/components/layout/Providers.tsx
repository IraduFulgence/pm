"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { SESSION_KEY, restoreSession } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

/**
 * Loads the workspace from localStorage (or seeds demo data on first run) before
 * rendering the app, and keeps the theme class on <html> in sync with Settings.
 *
 * When a real backend is added, this is the place to swap localStorage for API fetching.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const theme = useStore((s) => s.settings.theme);

  useEffect(() => {
    Promise.resolve(useStore.persist.rehydrate()).then(async () => {
      if (!useStore.getState().seeded) useStore.getState().seed();
      await restoreSession();
      setReady(true);
    });
    // Signing in or out in one tab applies to the others
    const onStorage = async (e: StorageEvent) => {
      if (e.key !== SESSION_KEY) return;
      await useStore.persist.rehydrate();
      await restoreSession();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  if (!ready) return <Spinner />;
  return <>{children}</>;
}
