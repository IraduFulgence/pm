import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  Flag,
  FolderKanban,
  GanttChart,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  SquareKanban,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/projects", label: "Projects", icon: FolderKanban },
      { href: "/activity", label: "Activity", icon: Activity },
    ],
  },
  {
    label: "Work",
    items: [
      { href: "/board", label: "Board", icon: SquareKanban },
      { href: "/tasks", label: "Tasks", icon: CheckSquare },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/timeline", label: "Timeline", icon: GanttChart },
      { href: "/milestones", label: "Milestones", icon: Flag },
    ],
  },
  {
    label: "Resources",
    items: [
      { href: "/team", label: "Team", icon: Users },
      { href: "/time", label: "Time tracking", icon: Clock },
      { href: "/budget", label: "Budget", icon: Wallet },
      { href: "/risks", label: "Risks & issues", icon: ShieldAlert },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

/** What a super admin sees before opening an organization. */
export const PLATFORM_NAV: typeof NAV_GROUPS = [
  {
    label: "Platform",
    items: [
      { href: "/organizations", label: "Organizations", icon: Building2 },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
