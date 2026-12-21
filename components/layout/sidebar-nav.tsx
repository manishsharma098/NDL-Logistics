"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  LayoutDashboard,
  Route,
  Settings,
  Truck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type NavItem = {
  href: string;
  label: string;
  icon: "dashboard" | "drivers" | "vehicles" | "trips" | "reports" | "settings" | "profile";
};

const icons: Record<NavItem["icon"], LucideIcon> = {
  dashboard: LayoutDashboard,
  drivers: Users,
  vehicles: Truck,
  trips: Route,
  reports: ClipboardList,
  settings: Settings,
  profile: UserRound,
};

export const ownerNav: NavItem[] = [
  { href: "/owner/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/owner/drivers", label: "Drivers", icon: "drivers" },
  { href: "/owner/vehicles", label: "Vehicles", icon: "vehicles" },
  { href: "/owner/trips", label: "Trips", icon: "trips" },
  { href: "/owner/reports", label: "Trip Reports", icon: "reports" },
  { href: "/owner/settings", label: "Settings", icon: "settings" },
];

export const driverNav: NavItem[] = [
  { href: "/driver/dashboard", label: "Trips", icon: "trips" },
  { href: "/driver/profile", label: "Profile", icon: "profile" },
];

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {items.map((item) => {
        const Icon = icons[item.icon];
        const active = item.href.endsWith("/dashboard")
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm",
              active ? "border-l-2 border-[#e51e31] bg-secondary font-medium text-white" : "text-foreground hover:bg-muted",
            )}
          >
            <Icon className="size-4" strokeWidth={1.75} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
