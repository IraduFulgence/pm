"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, Clock, LogOut, Menu, MoreHorizontal, Plus, Search, Square, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar, Button } from "@/components/ui";
import { TaskDetail } from "@/components/tasks/TaskDetail";
import { ReviewRequestModal } from "@/components/tasks/ReviewRequestModal";
import { TaskFormModal } from "@/components/tasks/TaskFormModal";
import { ProjectFormModal } from "@/components/projects/ProjectFormModal";
import { Notice } from "@/components/layout/Notice";
import { SearchPalette } from "@/components/layout/SearchPalette";
import { canAccessRoute, roleLabel } from "@/lib/permissions";
import { useAuth, useOrg, usePermissions } from "@/store/useAuth";
import { useStore, taskKeyOf } from "@/store/useStore";
import { useUI } from "@/store/useUI";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, PLATFORM_NAV, isActive } from "./nav";
import { CheckSquare, LayoutDashboard, SquareKanban } from "lucide-react";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { navOpen, setNavOpen, setSearchOpen } = useUI();
  const org = useOrg();

  // Close the mobile drawer on navigation
  useEffect(() => setNavOpen(false), [pathname, setNavOpen]);

  // Cmd/Ctrl+K opens search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSearchOpen]);

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-line bg-surface lg:flex">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setNavOpen(false)} />
          <aside className="animate-drawer absolute inset-y-0 left-0 flex w-72 max-w-[85vw] bg-surface shadow-xl">
            <SidebarContent onClose={() => setNavOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {org?.status === "suspended" && (
          <p className="bg-amber-500/15 px-4 py-2 text-center text-sm text-amber-800 dark:text-amber-300">{org.name} is suspended. Its people can&apos;t sign in.</p>
        )}
        <Topbar />
        <main className="flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-10 lg:pt-6">{children}</main>
      </div>

      {org && <MobileNav />}

      {/* Global overlays */}
      <TaskDetail />
      <ReviewRequestModal />
      <TaskLink />
      <TaskFormModal />
      <ProjectFormModal />
      <SearchPalette />
      <Notice />
    </div>
  );
}

/** Opens the task in a link such as /tasks?task=<id>, from an email, once the workspace has loaded. */
function TaskLink() {
  const loaded = useStore((s) => s.tasks.length > 0);
  const openTask = useUI((s) => s.openTask);
  useEffect(() => {
    if (!loaded) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("task");
    if (!id) return;
    if (useStore.getState().tasks.some((t) => t.id === id)) openTask(id);
    else useUI.getState().notify("That task was deleted, or you can't see it.");
    url.searchParams.delete("task");
    window.history.replaceState(null, "", url);
  }, [loaded, openTask]);
  return null;
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const org = useOrg();
  const openOrganization = useAuth((s) => s.openOrganization);
  const projects = useStore((s) => s.projects);
  const active = projects.filter((p) => p.status !== "completed");
  const { user, isSuperAdmin } = usePermissions();
  const logout = useAuth((s) => s.logout);
  const groups = (org ? NAV_GROUPS : PLATFORM_NAV).map((g) => ({ ...g, items: g.items.filter((i) => canAccessRoute(user, i.href, !!org)) })).filter((g) => g.items.length);

  return (
    <div className="flex w-full flex-col">
      <div className="flex h-14 items-center justify-between gap-2 border-b border-line px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2 font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-xs font-bold text-accent-fg">PM</span>
          <span className="truncate">{org?.name ?? "PMK Platform"}</span>
        </Link>
        {onClose && (
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </Button>
        )}
      </div>
      <nav className="scroll-thin flex-1 overflow-y-auto px-2 py-3">
        {isSuperAdmin && org && (
          <button
            onClick={async () => {
              await openOrganization(null);
              router.push("/organizations");
            }}
            className="mb-4 flex h-9 w-full items-center gap-2.5 rounded-lg border border-line px-2 text-sm hover:bg-surface-2"
          >
            <Building2 size={17} className="text-muted" /> All organizations
          </button>
        )}
        {groups.map((g) => (
          <div key={g.label} className="mb-4">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}</div>
            {g.items.map((item) => {
              const Icon = item.icon;
              const on = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm transition-colors",
                    on ? "bg-surface-2 font-medium text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
                  )}
                >
                  <Icon size={17} className={on ? "text-accent" : ""} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
        <div className={cn("mb-2", !active.length && "hidden")}>
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Active projects</div>
          {active.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-lg px-2 text-sm",
                pathname === `/projects/${p.id}` ? "bg-surface-2 font-medium" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
              <span className="truncate">{p.name}</span>
            </Link>
          ))}
        </div>
      </nav>
      {user && (
        <div className="pb-safe border-t border-line">
          <div className="flex items-center gap-2.5 p-3">
            <Avatar member={user} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted">{roleLabel(user.role)}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Topbar() {
  const { setNavOpen, setSearchOpen, openNewTask } = useUI();
  const { user: me, canManage } = usePermissions();
  const org = useOrg();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface/85 px-3 backdrop-blur sm:px-6 lg:px-8">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open menu">
        <Menu size={20} />
      </Button>
      {org && (
        <button
          onClick={() => setSearchOpen(true)}
          className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-3 text-sm text-muted hover:bg-surface-2 sm:max-w-sm"
        >
          <Search size={16} />
          <span className="truncate">Search tasks, projects…</span>
          <kbd className="ml-auto hidden rounded border border-line px-1.5 text-[10px] sm:inline">⌘K</kbd>
        </button>
      )}
      <div className="ml-auto flex items-center gap-2">
        <TimerPill />
        {org && canManage && (
          <Button variant="primary" className="hidden sm:inline-flex" onClick={() => openNewTask()}>
            <Plus size={16} /> New task
          </Button>
        )}
        <Link href="/settings" aria-label="Profile and settings">
          <Avatar member={me} size={30} />
        </Link>
      </div>
    </header>
  );
}

function TimerPill() {
  const timer = useStore((s) => s.timer);
  const task = useStore((s) => s.tasks.find((t) => t.id === s.timer?.taskId));
  const projects = useStore((s) => s.projects);
  const stopTimer = useStore((s) => s.stopTimer);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timer) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [timer]);
  if (!timer || !task) return null;
  const secs = Math.max(0, Math.floor((now - new Date(timer.startedAt).getTime()) / 1000));
  const hh = String(Math.floor(secs / 3600)).padStart(2, "0");
  const mm = String(Math.floor((secs % 3600) / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  return (
    <button
      onClick={stopTimer}
      title={`Stop timer on ${taskKeyOf(task, projects)}`}
      className="flex h-9 items-center gap-2 rounded-lg bg-rose-500/10 px-2.5 text-xs font-medium text-rose-600 dark:text-rose-400"
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
      </span>
      <span className="tabular-nums">
        {hh}:{mm}:{ss}
      </span>
      <Square size={12} className="fill-current" />
    </button>
  );
}

function MobileNav() {
  const pathname = usePathname();
  const { openNewTask, setNavOpen } = useUI();
  const { canManage } = usePermissions();
  const items = [
    { href: "/", label: "Home", icon: LayoutDashboard },
    { href: "/board", label: "Board", icon: SquareKanban },
    { href: "/tasks", label: "Tasks", icon: CheckSquare },
  ];
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden">
      <div className="grid h-16 grid-cols-5 items-center">
        {items.slice(0, 2).map((it) => (
          <MobileNavLink key={it.href} {...it} on={isActive(pathname, it.href)} />
        ))}
        {canManage ? (
          <div className="flex justify-center">
            <button
              onClick={() => openNewTask()}
              aria-label="New task"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg"
            >
              <Plus size={22} />
            </button>
          </div>
        ) : (
          <MobileNavLink href="/time" label="Time" icon={Clock} on={isActive(pathname, "/time")} />
        )}
        <MobileNavLink {...items[2]!} on={isActive(pathname, "/tasks")} />
        <button onClick={() => setNavOpen(true)} className="flex flex-col items-center gap-0.5 text-[11px] text-muted">
          <MoreHorizontal size={20} />
          More
        </button>
      </div>
    </nav>
  );
}

function MobileNavLink({ href, label, icon: Icon, on }: { href: string; label: string; icon: typeof LayoutDashboard; on: boolean }) {
  return (
    <Link href={href} className={cn("flex flex-col items-center gap-0.5 text-[11px]", on ? "text-accent" : "text-muted")}>
      <Icon size={20} />
      {label}
    </Link>
  );
}
