import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Activity, Bell, MessageSquare, RefreshCw, Wallet } from "lucide-react";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { systemHealthService } from "../../service/system-health.service";
import { card, useSystemHealthAccess } from "./health.shared";
import OtpHealthPanel from "./OtpHealthPanel";
import PushHealthPanel from "./PushHealthPanel";
import PaymentsHealthPanel from "./PaymentsHealthPanel";
export default function SystemHealthPage() {
  const { t } = useTranslation();
  const allowed = useSystemHealthAccess();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const section =
    params.get("section") === "payments"
      ? "payments"
      : params.get("section") === "push"
        ? "push"
        : "otp";
  const summary = useQuery({
    queryKey: ["system-health", "summary"],
    queryFn: ({ signal }) => systemHealthService.summary(signal),
    enabled: allowed,
    refetchInterval: 30_000,
  });
  return (
    <BasePageLayout
      title={t("health.title")}
      subtitle={t("health.subtitle")}
      headerActions={
        <AnatomyButton
          variant="secondary"
          isLoading={summary.isFetching}
          onClick={() =>
            void client.invalidateQueries({ queryKey: ["system-health"] })
          }
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          {t("health.refresh")}
        </AnatomyButton>
      }
    >
      <div className="space-y-6">
        {summary.isError && (
          <div role="alert" className={card}>
            {t("health.load_error")}
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-3">
          <div className={card}>
            <Activity className="mb-3 h-6 w-6 text-primary" />
            <h2 className="font-bold">{t("health.database")}</h2>
            <p className="mt-2 text-sm">
              {summary.data ? t("health.connected") : t("health.loading")}
            </p>
          </div>
          <div className={card}>
            <MessageSquare className="mb-3 h-6 w-6 text-primary" />
            <h2 className="font-bold">OTP / SMS</h2>
            {summary.data && (
              <div className="mt-2 space-y-1 text-sm">
                <p>
                  {t(
                    summary.data.otp.enabled &&
                      summary.data.otp.providerConfigured
                      ? "health.configured"
                      : "health.not_configured",
                  )}
                </p>
                <p>
                  {t(
                    summary.data.otp.webhookConfigured
                      ? "health.webhook_configured"
                      : "health.webhook_missing",
                  )}
                </p>
                <p>
                  {t("health.pending_count", {
                    count: summary.data.otp.pendingReview,
                  })}
                </p>
              </div>
            )}
          </div>
          <div className={card}>
            <Bell className="mb-3 h-6 w-6 text-primary" />
            <h2 className="font-bold">{t("health.push_title")}</h2>
            {summary.data && (
              <div className="mt-2 space-y-1 text-sm">
                <p>
                  {t("health.customer")}:{" "}
                  {t(
                    summary.data.push.customerConfigured
                      ? "health.configured"
                      : "health.not_configured",
                  )}
                </p>
                <p>
                  {t("health.driver")}:{" "}
                  {t(
                    summary.data.push.driverConfigured
                      ? "health.configured"
                      : "health.not_configured",
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
        <p className="text-sm text-text-muted">
          {t("health.configuration_notice")}
        </p>
        <nav className="flex flex-wrap gap-2" aria-label={t("health.sections")}>
          <AnatomyButton
            aria-pressed={section === "otp"}
            variant={section === "otp" ? "primary" : "secondary"}
            onClick={() => setParams({ section: "otp" })}
          >
            <MessageSquare className="mr-2 h-4 w-4" />
            OTP / SMS
          </AnatomyButton>
          <AnatomyButton
            aria-pressed={section === "push"}
            variant={section === "push" ? "primary" : "secondary"}
            onClick={() => setParams({ section: "push" })}
          >
            <Bell className="mr-2 h-4 w-4" />
            {t("health.push_title")}
          </AnatomyButton>
          <AnatomyButton
            aria-pressed={section === "payments"}
            variant={section === "payments" ? "primary" : "secondary"}
            onClick={() => setParams({ section: "payments" })}
          >
            <Wallet className="mr-2 h-4 w-4" />
            {t("health.payments.title")}
          </AnatomyButton>
        </nav>
        {section === "payments" ? (
          <PaymentsHealthPanel />
        ) : section === "push" ? (
          <PushHealthPanel />
        ) : (
          <OtpHealthPanel />
        )}
      </div>
    </BasePageLayout>
  );
}
