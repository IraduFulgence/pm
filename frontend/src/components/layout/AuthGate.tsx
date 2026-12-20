"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Empty, Spinner } from "@/components/ui";
import { canAccessRoute, isSuperAdmin, roleLabel } from "@/lib/permissions";
import { useAuth, useCurrentUser, useOrg } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

/** Shows the app only to signed-in users, and each page only to roles that may open it. */
export function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();
  const org = useOrg();
  const session = useAuth((s) => s.session);
  const problem = useAuth((s) => s.problem);
  const load = useAuth((s) => s.load);
  const suspended = useStore((s) => s.suspended);
  const signedOut = useAuth((s) => s.signedOut);
  const logout = useAuth((s) => s.logout);
  // Pages for people who aren't signed in
  const isLogin = ["/login", "/forgot-password", "/reset-password"].includes(pathname);
  const allowed = canAccessRoute(user, pathname, !!org);

  let redirect: string | null = null;
  if (!session && !isLogin) redirect = signedOut || pathname === "/" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`;
  // A super admin starts at the platform level and opens an organization from there
  else if (isSuperAdmin(user) && !isLogin && !org && !allowed) redirect = "/organizations";

  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (isLogin) return <>{children}</>;
  if (session && problem)
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <Empty
          title="Your workspace couldn't be loaded"
          hint={problem}
          action={
            <div className="flex gap-2">
              <Button variant="primary" onClick={load}>
                Try again
              </Button>
              <Button onClick={logout}>Sign out</Button>
            </div>
          }
        />
      </main>
    );

  if (suspended) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <Empty
          title={`${org?.name ?? "Your organization"} is suspended`}
          hint="Nobody can open this workspace right now. Your data is safe. Contact the platform team to reactivate it."
          action={<Button onClick={logout}>Sign out</Button>}
        />
      </main>
    );
  }

  if (!user || redirect) return <Spinner />;

  return (
    <AppShell>
      {allowed ? (
        children
      ) : (
        <Empty
          title="You don't have access to this page"
          hint={`It isn't available to the ${roleLabel(user.role)} role. Ask an admin if you need it.`}
          action={
            <Link href="/" className="text-sm text-accent">
              Back to dashboard
            </Link>
          }
        />
      )}
    </AppShell>
  );
}
