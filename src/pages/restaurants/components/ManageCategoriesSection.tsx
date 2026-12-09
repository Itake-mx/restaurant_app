import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRestaurants } from "../../../hooks/restaurants/use.restaurant";
import { useAppStore } from "../../../store/app.store";
import { ChefHat } from "lucide-react";
import { useTranslation } from "react-i18next";
import ManageCategoriesModal from "./ManageCategoriesModal";

interface ManageCategoriesSectionProps {
  isSidebarCollapsed: boolean;
  mobile: boolean;
  embedded?: boolean;
}

const ManageCategoriesSection: React.FC<ManageCategoriesSectionProps> = ({
  isSidebarCollapsed,
  mobile,
  embedded = false,
}: ManageCategoriesSectionProps) => {
  const { activeRestaurant } = useAppStore((state) => state);
  const { restaurants, isLoading } = useRestaurants(activeRestaurant?.id);
  const localRestaurant = restaurants[0] ?? activeRestaurant;
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const initialIds = useMemo(() => {
    return (localRestaurant?.categories ?? []).map((cat) => cat.id);
  }, [localRestaurant]);

  return (
    <div className={embedded ? "" : "p-4 border-t border-border"}>
      {isOpen &&
        createPortal(
          <ManageCategoriesModal
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            restaurantId={localRestaurant?.id ?? ""}
            initialSelectedIds={initialIds}
          />,
          document.body,
        )}
      <button
        type="button"
        title={
          isSidebarCollapsed && !mobile ? t("sidebar.cuisines") : undefined
        }
        aria-label={
          isSidebarCollapsed && !mobile ? t("sidebar.cuisines") : undefined
        }
        disabled={isLoading}
        onClick={() => setIsOpen(true)}
        className={`
            w-full min-h-11 flex items-center p-3 rounded-xl text-left text-text-muted hover:text-text-main hover:bg-surface-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50
            ${isSidebarCollapsed && !mobile ? "justify-center" : ""}
          `}
      >
        <ChefHat
          className={`w-5 h-5 shrink-0 ${!isSidebarCollapsed || mobile ? "mr-3" : ""}`}
        />
        {(!isSidebarCollapsed || mobile) && (
          <span className="font-medium text-sm">
            {t(embedded ? "sidebar.cuisines" : "categories.title")}
          </span>
        )}
      </button>
    </div>
  );
};

export default ManageCategoriesSection;
