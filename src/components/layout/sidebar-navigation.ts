import {
  Layers,
  Store,
  TicketPercent,
  Users,
  Utensils,
  Activity,
  Building2,
  LifeBuoy,
  type LucideIcon,
} from "lucide-react";
import { getMenuForRole, type UserRole } from "../../config/roles";

export type SidebarLink = ReturnType<typeof getMenuForRole>[number];
export type SidebarEntry =
  | { kind: "link"; link: SidebarLink }
  | { kind: "settings" }
  | { kind: "cuisines" };
export interface SidebarGroup {
  id: string;
  labelKey: string;
  icon: LucideIcon;
  entries: SidebarEntry[];
}
const restaurantGroups = [
  {
    id: "operations",
    labelKey: "sidebar.operations",
    icon: Layers,
    paths: ["/dashboard/orders", "/dashboard/orders/history"],
  },
  {
    id: "menu",
    labelKey: "sidebar.menu",
    icon: Utensils,
    paths: [
      "/dashboard/products",
      "/dashboard/menu-sections",
      "/dashboard/modifiers",
    ],
  },
  {
    id: "promotions",
    labelKey: "sidebar.promotions",
    icon: TicketPercent,
    paths: ["/dashboard/promotions", "/dashboard/coupons"],
  },
  {
    id: "team",
    labelKey: "sidebar.team",
    icon: Users,
    paths: ["/dashboard/users", "/dashboard/drivers"],
  },
  {
    id: "restaurant",
    labelKey: "sidebar.restaurant",
    icon: Store,
    paths: ["/dashboard/schedule"],
  },
];
const systemGroups = [
  {
    id: "platform",
    labelKey: "sidebar.platform",
    icon: Building2,
    paths: ["/admin/restaurants", "/admin/users", "/admin/categories"],
  },
  {
    id: "health",
    labelKey: "health.title",
    icon: Activity,
    paths: [
      "/admin/system-health",
      "/admin/system-health/otp",
      "/admin/system-health/push",
      "/admin/system-health/payments",
      "/admin/system-health/email-templates",
      "/admin/system-health/crashlytics",
    ],
  },
  {
    id: "assistance",
    labelKey: "sidebar.assistance",
    icon: LifeBuoy,
    paths: ["/admin/help-feedback"],
  },
];

/** Group only destinations already granted by the existing role/context configuration. */
export function getSidebarNavigation(
  role: UserRole,
  hasRestaurant: boolean,
): { direct: SidebarLink[]; groups: SidebarGroup[] } {
  const allowed = getMenuForRole(role, hasRestaurant);
  const isRestaurant = allowed.some((link) =>
    link.path.startsWith("/dashboard/"),
  );
  const grouped = new Set<string>();
  const groups = (isRestaurant ? restaurantGroups : systemGroups)
    .map((group) => {
      const entries: SidebarEntry[] = group.paths.flatMap((path) => {
        const link = allowed.find((item) => item.path === path);
        if (!link) return [];
        grouped.add(path);
        return [{ kind: "link" as const, link }];
      });
      if (group.id === "restaurant" && hasRestaurant) {
        entries.unshift({ kind: "settings" });
        entries.push({ kind: "cuisines" });
      }
      return {
        id: group.id,
        labelKey: group.labelKey,
        icon: group.icon,
        entries,
      };
    })
    .filter((group) => group.entries.length > 0);
  // Preserve future role-specific destinations not yet in this presentation map.
  return { direct: allowed.filter((link) => !grouped.has(link.path)), groups };
}

export function getActiveSidebarPath(
  navigation: ReturnType<typeof getSidebarNavigation>,
  pathname: string,
): string | undefined {
  return [
    ...navigation.direct,
    ...navigation.groups.flatMap((group) =>
      group.entries.flatMap((entry) =>
        entry.kind === "link" ? [entry.link] : [],
      ),
    ),
  ]
    .filter(
      (link) => pathname === link.path || pathname.startsWith(`${link.path}/`),
    )
    .sort((a, b) => b.path.length - a.path.length)[0]?.path;
}
