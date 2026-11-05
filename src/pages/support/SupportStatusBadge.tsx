import { useTranslation } from "react-i18next";
import type { SupportStatus } from "../../service/support.service";

export default function SupportStatusBadge({
  status,
}: {
  status: SupportStatus;
}) {
  const { t } = useTranslation();
  const colors = {
    pending: "bg-primary/10 text-primary",
    resolved: "bg-success/10 text-success",
    cancelled: "bg-danger-surface text-danger",
  };
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${colors[status]}`}
    >
      {t(`support.status.${status}`)}
    </span>
  );
}
