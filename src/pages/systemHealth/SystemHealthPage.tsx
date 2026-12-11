import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  Activity,
  Bug,
  Bell,
  Mail,
  MessageSquare,
  RefreshCw,
  Wallet,
} from "lucide-react";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { systemHealthService } from "../../service/system-health.service";
import { card, useSystemHealthAccess } from "./health.shared";
export default function SystemHealthPage() {
  const { t } = useTranslation();
  const allowed = useSystemHealthAccess();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const summary = useQuery({
    queryKey: ["system-health", "summary"],
    queryFn: ({ signal }) => systemHealthService.summary(signal),
    enabled: allowed,
    refetchInterval: 30_000,
  });
  const legacySection = params.get("section");
  if (legacySection && ["otp", "push", "payments"].includes(legacySection))
    return <Navigate to={`/admin/system-health/${legacySection}`} replace />;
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
        <section
          className="grid gap-4 md:grid-cols-2"
          aria-label={t("health.sections")}
        >
          {[
            {path: "crashlytics", title: t("health.crash.title"), description:t("health.crash.description"), icon:Bug},
            {
              path: "otp",
              title: t("health.otp_title"),
              description: t("health.otp_description"),
              icon: MessageSquare,
            },
            {
              path: "push",
              title: t("health.push_title"),
              description: t("health.push_notice"),
              icon: Bell,
            },
            {
              path: "payments",
              title: t("health.payments.title"),
              description: t("health.payments.description"),
              icon: Wallet,
            },
            {
              path: "email-templates",
              title: t("health.email.title"),
              description: t("health.email.description"),
              icon: Mail,
            },
          ].map((section) => (
            <Link
              key={section.path}
              to={`/admin/system-health/${section.path}`}
              className={`${card} block transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
            >
              <section.icon className="mb-3 h-6 w-6 text-primary" />
              <h2 className="text-lg font-bold">{section.title}</h2>
              <p className="mt-2 text-sm text-text-muted">
                {section.description}
              </p>
            </Link>
          ))}
        </section>
      </div>
    </BasePageLayout>
  );
}
