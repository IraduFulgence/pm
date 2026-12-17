"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Empty, Spinner } from "@/components/ui";
import { canAccessRoute, isSuperAdmin, roleLabel } from "@/lib/permissions";
import { useAuth, useCurrentUser, useOrg } from "@/store/useAuth";

/** Shows the app only to signed-in users, and each page only to roles that may open it. */
export function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();
  const org = useOrg();
  const signedOut = useAuth((s) => s.signedOut);
  const logout = useAuth((s) => s.logout);
  const isLogin = pathname === "/login";
  const allowed = canAccessRoute(user, pathname, !!org);

  let redirect: string | null = null;
  if (!user && !isLogin) redirect = signedOut || pathname === "/" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`;
  // A super admin starts at the platform level and opens an organization from there
  else if (isSuperAdmin(user) && !isLogin && !org && !allowed) redirect = "/organizations";

  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (isLogin) return <>{children}</>;
  if (!user || redirect) return <Spinner />;

  if (!isSuperAdmin(user) && org?.status !== "active") {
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
