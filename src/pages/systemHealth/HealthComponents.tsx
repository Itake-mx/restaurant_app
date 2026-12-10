import { useTranslation } from "react-i18next";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
export function HealthState({ value }: { value: string | null | undefined }) {
  const { t } = useTranslation();
  const state = value ?? "unknown";
  return (
    <span className="inline-flex rounded-full bg-surface-muted px-3 py-1 text-xs font-semibold">
      {t(`health.states.${state}`, { defaultValue: state })}
    </span>
  );
}
export function HealthPagination({
  page,
  totalPages,
  total,
  change,
}: {
  page: number;
  totalPages: number;
  total: number;
  change: (page: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <span className="text-sm text-text-muted">
        {t("health.pagination", {
          page,
          totalPages: Math.max(1, totalPages),
          total,
        })}
      </span>
      <div className="flex gap-2">
        <AnatomyButton
          variant="secondary"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          {t("health.previous")}
        </AnatomyButton>
        <AnatomyButton
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => change(page + 1)}
        >
          {t("health.next")}
        </AnatomyButton>
      </div>
    </div>
  );
}
