import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, ChevronUp, LogOut } from "lucide-react";
import { useLayoutStore } from "../../store/layout.store";
import { useAuthStore } from "../../store/auth.store";
import { useAppStore } from "../../store/app.store";
import { ROLES, type UserRole } from "../../config/roles";
import { useTranslation } from "react-i18next";
import { useLogout } from "../../hooks/auth/use.logout";
import ManageCategoriesSection from "../../pages/restaurants/components/ManageCategoriesSection";
import ManageRestaurantSettingsSection from "../../pages/restaurants/components/ManageRestaurantSettingsSection";
import BrandLogo from "../common/BrandLogo";
import {
  getActiveSidebarPath,
  getSidebarNavigation,
  type SidebarLink,
} from "./sidebar-navigation";

interface SidebarProps {
  mobile?: boolean;
  onNavigate?: () => void;
}

function Navigation({
  role,
  restaurantId,
  compact,
  onNavigate,
}: {
  role: UserRole;
  restaurantId?: string;
  compact: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setSidebarCollapsed = useLayoutStore(
    (state) => state.setSidebarCollapsed,
  );
  const navigation = getSidebarNavigation(role, !!restaurantId);
  const activePath = getActiveSidebarPath(navigation, pathname);
  const activeGroup = navigation.groups.find((group) =>
    group.entries.some(
      (entry) => entry.kind === "link" && entry.link.path === activePath,
    ),
  )?.id;
  // The navigation is keyed by account, restaurant and route below.
  const [expandedGroup, setExpandedGroup] = useState<string | null>(
    activeGroup ?? null,
  );
  const id = useId();
  const navRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ above: false, below: false });
  const measure = () => {
    const nav = navRef.current;
    if (!nav) return;
    const above = nav.scrollTop > 2;
    const below = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 2;
    setOverflow((previous) =>
      previous.above === above && previous.below === below
        ? previous
        : { above, below },
    );
  };
  useEffect(() => {
    const nav = navRef.current;
    const content = contentRef.current;
    if (!nav || !content) return;
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    observer.observe(content);
    const frame = requestAnimationFrame(measure);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const label = (link: SidebarLink) =>
    t(
      link.path === "/dashboard/home"
        ? "sidebar.summary"
        : link.path === "/dashboard/modifiers"
          ? "sidebar.extras"
          : link.labelKey,
      link.label,
    );
  const renderLink = (link: SidebarLink, nested = false) => (
    <button
      key={link.path}
      type="button"
      onClick={() => {
        navigate(link.path);
        onNavigate?.();
      }}
      aria-current={activePath === link.path ? "page" : undefined}
      aria-label={compact ? label(link) : undefined}
      title={compact ? label(link) : undefined}
      className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${activePath === link.path ? "bg-primary font-semibold text-primary-contrast shadow-sm" : "text-text-muted hover:bg-surface-muted hover:text-text-main"} ${compact ? "justify-center" : ""} ${nested ? "font-medium" : "font-semibold"}`}
    >
      <link.icon aria-hidden="true" className="h-5 w-5 shrink-0" />
      {!compact && <span className="min-w-0 leading-5">{label(link)}</span>}
    </button>
  );

  return (
    <div className="relative min-h-0 flex-1">
      <nav
        ref={navRef}
        onScroll={measure}
        aria-label={t("navigation.main")}
        className="h-full overflow-y-auto overscroll-contain px-3 py-4"
        style={{
          scrollbarWidth: "thin",
          scrollbarColor: "var(--color-border-strong) transparent",
          scrollbarGutter: "stable",
        }}
      >
        <div ref={contentRef} className="space-y-2">
          {navigation.direct.map((link) => renderLink(link))}
          {navigation.groups.map((group) => {
            const expanded = !compact && group.id === expandedGroup;
            return (
              <section
                key={group.id}
                className={
                  expanded
                    ? "rounded-2xl bg-surface-muted/60 p-1"
                    : "border-b border-border/60 pb-1 last:border-b-0"
                }
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`${id}-${group.id}`}
                  title={compact ? t(group.labelKey) : undefined}
                  aria-label={compact ? t(group.labelKey) : undefined}
                  onClick={() => {
                    if (compact) setSidebarCollapsed(false);
                    setExpandedGroup(!compact && expanded ? null : group.id);
                  }}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${compact ? "justify-center" : ""} ${compact && activeGroup === group.id ? "bg-primary text-primary-contrast" : activeGroup === group.id ? "text-text-main" : "text-text-muted hover:bg-surface-muted hover:text-text-main"}`}
                >
                  <group.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {!compact && (
                    <>
                      <span className="min-w-0 flex-1">
                        {t(group.labelKey)}
                      </span>
                      <span
                        aria-hidden="true"
                        className="min-w-5 rounded-full bg-surface-muted px-1.5 text-center text-xs text-text-muted"
                      >
                        {group.entries.length}
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "rotate-90" : ""}`}
                      />
                    </>
                  )}
                </button>
                <div
                  id={`${id}-${group.id}`}
                  hidden={!expanded}
                  className="space-y-1 pb-1 pl-3 pr-1"
                >
                  {expanded &&
                    group.entries.map((entry) =>
                      entry.kind === "link" ? (
                        renderLink(entry.link, true)
                      ) : entry.kind === "settings" ? (
                        <ManageRestaurantSettingsSection
                          key="settings"
                          isSidebarCollapsed={false}
                          mobile={false}
                          embedded
                        />
                      ) : (
                        <ManageCategoriesSection
                          key="cuisines"
                          isSidebarCollapsed={false}
                          mobile={false}
                          embedded
                        />
                      ),
                    )}
                </div>
              </section>
            );
          })}
        </div>
      </nav>
      {overflow.above && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 flex h-5 justify-center bg-gradient-to-b from-background-sidebar to-transparent text-text-muted"
        >
          <ChevronUp className="h-4 w-4" />
        </div>
      )}
      {overflow.below && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 flex h-5 items-end justify-center bg-gradient-to-t from-background-sidebar to-transparent text-text-muted"
        >
          <ChevronDown className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}

export default function Sidebar({ mobile = false, onNavigate }: SidebarProps) {
  const { t } = useTranslation();
  const { isSidebarCollapsed } = useLayoutStore();
  const { pathname } = useLocation();
  const { logout, isLoading } = useLogout();
  const activeRestaurant = useAppStore((state) => state.activeRestaurant);
  const user = useAuthStore((state) => state.user);
  const compact = isSidebarCollapsed && !mobile;
  const title =
    activeRestaurant?.name ||
    (user?.role.name === ROLES.SUPER_ADMIN
      ? "Super Admin Panel"
      : t("restaurants.restaurants"));
  return (
    <div
      className={`flex h-full min-h-0 flex-col border-r border-border bg-background-sidebar transition-all duration-300 ${mobile ? "w-full" : compact ? "w-20" : "w-64"}`}
    >
      <div className="flex h-20 shrink-0 items-center justify-center gap-3 border-b border-border px-4">
        {activeRestaurant ? (
          activeRestaurant.logoUrl ? (
            <img
              src={activeRestaurant.logoUrl}
              alt={activeRestaurant.name}
              className="h-10 w-10 shrink-0 rounded-full border-2 border-background-card object-cover shadow-sm"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-xl font-bold text-primary-contrast">
              {activeRestaurant.name.charAt(0).toUpperCase()}
            </div>
          )
        ) : (
          <BrandLogo
            compact={compact}
            className={compact ? "h-11 w-11 shrink-0" : "h-14 w-28 shrink-0"}
          />
        )}
        {!compact && (
          <div className="min-w-0">
            <p
              title={title}
              className={`truncate font-bold leading-tight text-text-main ${activeRestaurant ? "text-sm" : "text-[10px]"}`}
            >
              {title}
            </p>
            {activeRestaurant && (
              <p className="mt-1 truncate text-[10px] font-medium uppercase tracking-wider text-text-muted">
                {t("sidebar.restaurant")}
              </p>
            )}
          </div>
        )}
      </div>
      {user ? (
        <Navigation
          key={`${user.id}:${user.role.name}:${activeRestaurant?.id ?? "global"}:${pathname}`}
          role={user.role.name as UserRole}
          restaurantId={activeRestaurant?.id}
          compact={compact}
          onNavigate={onNavigate}
        />
      ) : (
        <div className="min-h-0 flex-1" />
      )}
      <div className="flex shrink-0 items-center gap-1 border-t border-border px-3 py-2">
        <button
          type="button"
          disabled={isLoading}
          title={compact ? t("login.logout") : undefined}
          aria-label={t("login.logout")}
          onClick={async () => {
            await logout();
            onNavigate?.();
          }}
          className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${compact ? "justify-center" : ""}`}
        >
          <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" />
          {!compact && <span>{t("login.logout")}</span>}
        </button>
        {!compact && (
          <span className="shrink-0 text-[10px] text-text-muted">
            {import.meta.env.VITE_APP_VERSION}
          </span>
        )}
      </div>
    </div>
  );
}
