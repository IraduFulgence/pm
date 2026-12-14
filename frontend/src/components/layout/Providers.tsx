"use client";

import { useEffect, useState, type ReactNode } from "react";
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
    Promise.resolve(useStore.persist.rehydrate()).then(() => {
      if (!useStore.getState().seeded) useStore.getState().seed();
      setReady(true);
    });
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

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent" aria-label="Loading" />
      </div>
    );
  }
  return <>{children}</>;
}
