"use client";

import { eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Avatar, Button, Field, Input, Spinner } from "@/components/ui";
import { DEMO_PASSWORD } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { ROLES, canAccessRoute } from "@/lib/permissions";
import { useAuth, useCurrentUser, useOrg } from "@/store/useAuth";
import { useWorkspace } from "@/store/useStore";

/** The page the user was sent here from, limited to paths inside this app. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !URL.canParse(next, window.location.origin)) return "/";
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin && url.pathname !== "/login" ? url.pathname : "/";
}

export default function LoginPage() {
  const router = useRouter();
  const user = useCurrentUser();
  const login = useAuth((s) => s.login);
  const org = useOrg();
  const { members, organizations } = useWorkspace();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Covers both a fresh login and opening /login while already signed in
  useEffect(() => {
    if (!user) return;
    const next = nextPath();
    router.replace(canAccessRoute(user, next, !!org) ? next : "/");
  }, [user, org, router]);

  const signIn = async (mail: string, pass: string) => {
    setBusy(true);
    setError("");
    try {
      await login(mail, pass);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void signIn(email, password);
  };

  if (user) return <Spinner />;

  const demo = ROLES.flatMap((role) => {
    const member = members.find((m) => m.role === role.id && m.email);
    const org = organizations.find((o) => o.id === member?.orgId);
    return member ? [{ role, member, org }] : [];
  });

  return (
    <main className="flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <div className="grid w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-xl shadow-black/5 lg:max-w-4xl lg:grid-cols-[1.15fr_1fr]">
        <div className="p-6 sm:p-10">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-xs font-bold text-accent-fg">PM</span>
            PMK Platform
          </div>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">Sign in to your workspace</h1>
          <p className="mt-1 text-sm text-muted">Use the email your organization registered for you.</p>

          <form onSubmit={onSubmit} className="mt-6 grid gap-4">
            <Field label="Email">
              <Input type="email" name="email" autoComplete="username" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="h-11" />
            </Field>
            <div className="relative">
              <Field label="Password">
                <Input
                  type={show ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 pr-11"
                />
              </Field>
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-0 bottom-0 flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {error && (
              <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={busy} className="h-11 w-full">
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          {demo.length > 0 && (
            <section className="mt-8 border-t border-line pt-5" aria-labelledby="demo-heading">
              <h2 id="demo-heading" className="text-xs font-medium text-muted">
                Or try a demo account (password <code className="font-mono text-fg">{DEMO_PASSWORD}</code>)
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {demo.map(({ role, member, org }) => (
                  <button
                    key={role.id}
                    type="button"
                    disabled={busy}
                    title={role.summary}
                    onClick={() => {
                      setEmail(member.email);
                      setPassword(DEMO_PASSWORD);
                      void signIn(member.email, DEMO_PASSWORD);
                    }}
                    className="flex min-h-11 items-center gap-2.5 rounded-lg border border-line px-2.5 py-2 text-left hover:border-accent/50 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
                  >
                    <Avatar member={member} size={26} />
                    <span className="min-w-0">
                      <span className="block text-sm leading-tight font-medium">{role.label}</span>
                      <span className="block truncate text-xs text-muted">{org?.name ?? "All organizations"}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
        <TodayPanel />
      </div>
    </main>
  );
}

/** Greeting, live local time and this month. On small screens it shrinks to one line above the form. */
function TodayPanel() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const week = { weekStartsOn: 1 } as const;
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(now), week), end: endOfWeek(endOfMonth(now), week) });

  return (
    <aside
      aria-label="Current date and time"
      className="order-first flex flex-col justify-between border-b border-line bg-accent/8 px-6 py-3 sm:px-10 lg:order-last lg:border-b-0 lg:border-l lg:p-10"
    >
      <div>
        <p className="hidden text-sm font-medium text-accent lg:block">{greeting}</p>
        <time dateTime={format(now, "yyyy-MM-dd'T'HH:mm")} className="flex items-baseline justify-between gap-3 lg:mt-2 lg:block">
          <span className="text-sm font-semibold tabular-nums lg:block lg:text-5xl lg:tracking-tight">
            {/* 12 or 24 hours, whichever the visitor's browser uses */}
            {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
          <span className="text-sm text-muted lg:mt-2 lg:block">{format(now, "EEEE, MMMM d")}</span>
        </time>
      </div>

      {/* The date is already in the text above, so the calendar is skipped by screen readers */}
      <div aria-hidden className="hidden lg:block">
        <p className="mb-3 text-sm font-medium">{format(now, "MMMM yyyy")}</p>
        <div className="grid grid-cols-7 gap-y-1 text-center text-xs tabular-nums">
          {days.slice(0, 7).map((d) => (
            <span key={d.getDay()} className="pb-1 text-muted">
              {format(d, "EEEEEE")}
            </span>
          ))}
          {days.map((d) => (
            <span
              key={d.toISOString()}
              className={cn("mx-auto flex h-8 w-8 items-center justify-center rounded-full", !isSameMonth(d, now) && "text-muted/50", isSameDay(d, now) && "bg-accent font-semibold text-accent-fg")}
            >
              {format(d, "d")}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}
