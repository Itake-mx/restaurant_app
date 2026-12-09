import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Settings, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Restaurant } from "../../../data/models/restaurant/restaurant";
import { isSuperAdmin } from "../../../data/models/user/utils/user.utils";
import { useRestaurants } from "../../../hooks/restaurants/use.restaurant";
import { useAppStore } from "../../../store/app.store";
import { useAuthStore } from "../../../store/auth.store";
import ManageRestaurantSettingsModal from "./ManageRestaurantSettingsModal";

interface ManageRestaurantSettingsSectionProps {
  isSidebarCollapsed: boolean;
  mobile: boolean;
  restaurantId?: string;
  embedded?: boolean;
}

const ManageRestaurantSettingsSection: React.FC<
  ManageRestaurantSettingsSectionProps
> = ({ isSidebarCollapsed, mobile, restaurantId, embedded = false }) => {
  const { t } = useTranslation();
  const { activeRestaurant } = useAppStore((state) => state);
  const { user } = useAuthStore((state) => state);
  const { getRestaurantById, isLoading } = useRestaurants();

  const [localRestaurant, setLocalRestaurant] = useState<Restaurant | null>(
    null,
  );
  const [isOpen, setIsOpen] = useState(false);

  const effectiveId = restaurantId || activeRestaurant?.id || "";
  const canAccessAdminMode = user ? isSuperAdmin(user) : false;

  const handleOpen = async () => {
    if (!effectiveId) return;
    const details = await getRestaurantById(effectiveId);
    setLocalRestaurant(details);
    setIsOpen(true);
  };

  return (
    <div className={embedded ? "" : "p-4 border-t border-border"}>
      {isOpen &&
        localRestaurant &&
        createPortal(
          <ManageRestaurantSettingsModal
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            restaurant={localRestaurant}
            isAdminMode={canAccessAdminMode}
            onSuccess={() => {}}
          />,
          document.body,
        )}

      <button
        type="button"
        title={
          isSidebarCollapsed && !mobile
            ? t(
                canAccessAdminMode
                  ? "settings.admin_config"
                  : "sidebar.settings",
              )
            : undefined
        }
        aria-label={
          isSidebarCollapsed && !mobile
            ? t(
                canAccessAdminMode
                  ? "settings.admin_config"
                  : "sidebar.settings",
              )
            : undefined
        }
        disabled={isLoading || !effectiveId}
        onClick={handleOpen}
        className={`
            w-full min-h-11 flex items-center p-3 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50
            ${
              canAccessAdminMode
                ? "text-primary bg-primary/10 hover:bg-primary/20"
                : "text-text-muted hover:text-text-main hover:bg-surface-muted"
            }
            ${isSidebarCollapsed && !mobile ? "justify-center" : ""}
          `}
      >
        {canAccessAdminMode ? (
          <ShieldCheck
            className={`w-5 h-5 shrink-0 ${!isSidebarCollapsed || mobile ? "mr-3" : ""}`}
          />
        ) : (
          <Settings
            className={`w-5 h-5 shrink-0 ${!isSidebarCollapsed || mobile ? "mr-3" : ""}`}
          />
        )}

        {(!isSidebarCollapsed || mobile) && (
          <span className="font-medium text-sm">
            {canAccessAdminMode
              ? t("settings.admin_config")
              : t(embedded ? "sidebar.settings" : "settings.title")}
          </span>
        )}
      </button>
    </div>
  );
};

export default ManageRestaurantSettingsSection;
