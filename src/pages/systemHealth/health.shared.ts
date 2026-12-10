import { useAuthStore } from "../../store/auth.store";
import { useAppStore } from "../../store/app.store";
import { ROLES } from "../../config/roles";
export const control =
  "mt-1 min-h-11 w-full rounded-control border border-border bg-background-card px-3 text-text-main";
export const card = "rounded-card border border-border bg-background-card p-5";
export const reviewStatuses = [
  "pending",
  "reviewed",
  "resolved",
  "cancelled",
] as const;
export function useSystemHealthAccess() {
  const role = useAuthStore((s) => s.user?.role.name);
  const restaurant = useAppStore((s) => s.activeRestaurant);
  return role === ROLES.SUPER_ADMIN && !restaurant;
}
export function healthDate(value: string | null | undefined, language: string) {
  return value ? new Date(value).toLocaleString(language) : "—";
}
