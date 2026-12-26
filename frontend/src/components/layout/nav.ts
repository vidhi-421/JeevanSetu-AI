import {
  Activity, BarChart3, Bell, ClipboardList, FileText, History, House, LayoutDashboard, LifeBuoy, Map, MessageSquareText,
  Mic, Package, PhoneCall, Settings, ShieldCheck, Siren, Users, Workflow, CloudOff, BookOpen, Boxes, ScanSearch,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/data/types";

export interface NavItem {
  to: string;
  key: string;
  icon: LucideIcon;
  end?: boolean;
}

export const ADMIN_NAV: NavItem[][] = [
  [
    { to: "/admin", key: "overview", icon: House, end: true },
    { to: "/admin/map", key: "map", icon: Map },
    { to: "/admin/incidents", key: "incidents", icon: Siren },
    { to: "/admin/teams", key: "teams", icon: Users },
    { to: "/admin/resources", key: "resources", icon: Boxes },
  ],
  [
    { to: "/admin/calling-agent", key: "calling", icon: PhoneCall },
    { to: "/admin/fusion", key: "fusion", icon: Workflow },
  ],
  [
    { to: "/admin/analytics", key: "analytics", icon: Activity },
    { to: "/admin/responsible-ai", key: "responsible", icon: ShieldCheck },
  ],
  [{ to: "/admin/settings", key: "settings", icon: Settings }],
];

export const CITIZEN_NAV: NavItem[][] = [
  [
    { to: "/citizen", key: "dashboard", icon: LayoutDashboard, end: true },
    { to: "/citizen/report", key: "report", icon: Siren },
    { to: "/citizen/reports", key: "myReports", icon: FileText },
    { to: "/citizen/shelters", key: "shelters", icon: LifeBuoy },
  ],
  [
    { to: "/citizen/assistant", key: "assistant", icon: MessageSquareText },
    { to: "/citizen/voice", key: "voice", icon: Mic },
  ],
  [
    { to: "/citizen/safety", key: "safety", icon: BookOpen },
    { to: "/citizen/drafts", key: "drafts", icon: CloudOff },
    { to: "/citizen/profile", key: "profile", icon: Settings },
  ],
];

export const RESCUE_NAV: NavItem[][] = [
  [
    { to: "/rescue", key: "dashboard", icon: LayoutDashboard, end: true },
    { to: "/rescue/missions", key: "missions", icon: ClipboardList },
    { to: "/rescue/map", key: "map", icon: Map },
    { to: "/rescue/requests", key: "requests", icon: Package },
    { to: "/rescue/history", key: "history", icon: History },
  ],
  [{ to: "/rescue/profile", key: "profile", icon: Settings }],
];

export const navFor = (role: Role) => (role === "ADMIN" ? ADMIN_NAV : role === "CITIZEN" ? CITIZEN_NAV : RESCUE_NAV);
export const homeFor = (role: Role) => (role === "ADMIN" ? "/admin" : role === "CITIZEN" ? "/citizen" : "/rescue");
export { Bell, BarChart3, ScanSearch };
