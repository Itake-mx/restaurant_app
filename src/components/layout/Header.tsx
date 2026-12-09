import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell, ChevronDown, Info, Menu, PanelLeft, User } from "lucide-react";
import { useLayoutStore } from "../../store/layout.store";
import { useAuthStore } from "../../store/auth.store";
import ThemeToggle from "../common/ThemeToggle";
import { getUserDisplayName } from "../../data/models/user/utils/user.utils";
import { useTranslation } from "react-i18next";
import ProfilePanel from "../profile/ProfilePanel";

interface HeaderProps {
  onMobileMenuClick?: () => void;
  isMobileMenuOpen?: boolean;
}

const Header: React.FC<HeaderProps> = ({
  onMobileMenuClick,
  isMobileMenuOpen = false,
}) => {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const { toggleSidebar, isSidebarCollapsed } = useLayoutStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuId = useId();
  const profileAreaRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeProfile = useCallback(() => {
    setProfileOpen(false);
    triggerRef.current?.focus();
  }, []);
  const profileOptions = [
    {
      key: "profile",
      label: t("profile.title"),
      icon: User,
      select: () => {
        setMenuOpen(false);
        setProfileOpen(true);
      },
    },
  ];

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
      ?.focus();
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !profileAreaRef.current?.contains(event.target)
      )
        setMenuOpen(false);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
      if (
        !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) ||
        !menuRef.current?.contains(document.activeElement)
      )
        return;
      event.preventDefault();
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]',
        ),
      );
      const index = items.findIndex((item) => item === document.activeElement);
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) %
              items.length;
      items[next]?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard);
    };
  }, [menuOpen]);

  return (
    <>
      <header className="h-16 bg-background-card border-b border-border flex items-center justify-between px-6 sticky top-0 z-30 transition-colors duration-300">
        <div className="flex items-center gap-4">
          <button
            onClick={onMobileMenuClick}
            aria-label={t("navigation.open_menu", "Open navigation menu")}
            aria-controls="mobile-navigation"
            aria-expanded={isMobileMenuOpen}
            className="md:hidden p-2 hover:bg-background rounded-lg text-text-muted transition-colors"
          >
            <Menu className="w-6 h-6" />
          </button>

          <button
            onClick={toggleSidebar}
            className="hidden md:block p-2 hover:bg-background rounded-lg text-text-muted hover:text-text-main transition-colors"
            title={t("navigation.toggle_sidebar", "Toggle sidebar")}
            aria-label={t("navigation.toggle_sidebar", "Toggle sidebar")}
          >
            {isSidebarCollapsed ? (
              <Menu className="w-6 h-6" />
            ) : (
              <PanelLeft className="w-6 h-6" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 md:gap-6 ml-auto">
          <ThemeToggle />

          <div className="flex items-center gap-1 sm:gap-3 md:gap-4 border-r border-border pr-2 sm:pr-4 md:pr-6">
            <button
              aria-label={t("notifications.title", "Notifications")}
              className="relative p-2 text-text-muted hover:bg-background hover:text-text-main rounded-full transition-colors"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-danger rounded-full border-2 border-background-card"></span>
            </button>

            <button
              aria-label={t("common.information", "Information")}
              className="p-2 text-text-muted hover:bg-background hover:text-text-main rounded-full transition-colors"
            >
              <Info className="w-5 h-5" />
            </button>
          </div>

          <div
            ref={profileAreaRef}
            className="relative"
            onBlur={(event) => {
              if (
                event.relatedTarget instanceof Node &&
                !event.currentTarget.contains(event.relatedTarget)
              )
                setMenuOpen(false);
            }}
          >
            <button
              ref={triggerRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-controls={profileMenuId}
              aria-label={t("profile.open_menu")}
              onClick={() => setMenuOpen((open) => !open)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setMenuOpen(true);
                }
              }}
              className="flex items-center gap-3 p-2 -mr-2 hover:bg-background rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden border border-border bg-surface-muted flex items-center justify-center">
                {currentUser?.profileImageUrl ? (
                  <img
                    src={currentUser.profileImageUrl}
                    alt={currentUser.username || t("users.user")}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-text-muted" />
                )}
              </div>
              <div className="hidden sm:block text-right">
                <p className="text-sm font-semibold text-text-main leading-none">
                  {getUserDisplayName(currentUser) || "Admin"}
                </p>
                <p className="text-xs text-text-muted mt-0.5 capitalize">
                  {currentUser?.role.name?.replace("_", " ") || t("users.user")}
                </p>
              </div>
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 text-text-muted"
              />
            </button>
            {menuOpen && (
              <div
                ref={menuRef}
                id={profileMenuId}
                role="menu"
                aria-label={t("profile.open_menu")}
                className="absolute right-0 top-full z-40 mt-2 min-w-48 rounded-xl border border-border bg-background-card p-1 shadow-lg"
              >
                {profileOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    role="menuitem"
                    onClick={option.select}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-4 py-2 text-left text-sm text-text-main hover:bg-surface-muted focus:bg-surface-muted focus:outline-none"
                  >
                    <option.icon className="h-4 w-4" aria-hidden="true" />
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      {profileOpen && currentUser && (
        <ProfilePanel
          key={currentUser.id}
          userId={currentUser.id}
          onClose={closeProfile}
        />
      )}
    </>
  );
};

export default Header;
