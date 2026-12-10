import { HealthPagination, HealthState } from "./HealthComponents";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import {
  systemHealthService,
  type OtpFilters,
  type ReviewStatus,
  type PushProfile,
} from "../../service/system-health.service";
import {
  card,
  control,
  healthDate,
  reviewStatuses,
  useSystemHealthAccess,
} from "./health.shared";

export default function OtpHealthPanel() {
  const { t, i18n } = useTranslation();
  const allowed = useSystemHealthAccess();
  const [filters, setFilters] = useState<OtpFilters>({
    page: 1,
    limit: 20,
    delivery: "failed",
  });
  const [phone, setPhone] = useState("");
  const query = useQuery({
    queryKey: ["system-health", "otp", filters],
    queryFn: ({ signal }) => systemHealthService.otpList(filters, signal),
    enabled: allowed,
    refetchInterval: 30_000,
  });
  const result = query.data;
  return (
    <section className="space-y-4">
      <div className={card}>
        <h2 className="text-lg font-bold">{t("health.otp_title")}</h2>
        <p className="mt-1 text-sm text-text-muted">
          {t("health.otp_description")}
        </p>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setFilters({
                ...filters,
                page: 1,
                phone: phone.trim() || undefined,
              });
            }}
            className="flex items-end gap-2"
          >
            <label className="min-w-0 flex-1 text-sm">
              {t("health.phone")}
              <input
                className={control}
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </label>
            <AnatomyButton variant="secondary" type="submit">
              {t("health.search")}
            </AnatomyButton>
          </form>
          <label className="text-sm">
            {t("health.review_status")}
            <select
              className={control}
              value={filters.status ?? ""}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  page: 1,
                  status: (event.target.value as ReviewStatus) || undefined,
                })
              }
            >
              <option value="">{t("health.all")}</option>
              {reviewStatuses.map((s) => (
                <option key={s} value={s}>
                  {t(`health.review.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t("health.profile")}
            <select
              className={control}
              value={filters.profile ?? ""}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  page: 1,
                  profile: (event.target.value as PushProfile) || undefined,
                })
              }
            >
              <option value="">{t("health.all")}</option>
              <option value="customer">{t("health.customer")}</option>
              <option value="driver">{t("health.driver")}</option>
            </select>
          </label>
          <label className="text-sm">
            {t("health.delivery_filter")}
            <select
              className={control}
              value={filters.delivery}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  page: 1,
                  delivery: event.target.value as "all" | "failed",
                })
              }
            >
              <option value="failed">{t("health.failed_sms")}</option>
              <option value="all">{t("health.all_attempts")}</option>
            </select>
          </label>
        </div>
      </div>
      {query.isError ? (
        <div role="alert" className={card}>
          {t("health.load_error")}{" "}
          <AnatomyButton
            variant="secondary"
            onClick={() => void query.refetch()}
          >
            {t("health.refresh")}
          </AnatomyButton>
        </div>
      ) : query.isLoading ? (
        <p role="status">{t("health.loading")}</p>
      ) : (
        <>
          {result?.items.length === 0 && (
            <div className={`${card} text-text-muted`}>
              {t("health.no_cases")}
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {result?.items.map((record) => {
              const sms = [...record.attempts]
                .reverse()
                .find((a) => a.channel === "sms");
              const whatsapp = [...record.attempts]
                .reverse()
                .find((a) => a.channel === "whatsapp");
              return (
                <article key={record.id} className={`${card} space-y-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold">{record.phone}</h3>
                      <p className="text-sm text-text-muted">
                        {t(`health.${record.profile}`)} ·{" "}
                        {healthDate(record.createdAt, i18n.language)}
                      </p>
                    </div>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">
                      {t(`health.review.${record.reviewStatus}`)}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="mb-1 text-text-muted">SMS</dt>
                      <dd className="flex flex-wrap gap-1">
                        {sms && <HealthState value={sms.sendStatus} />}
                        <HealthState
                          value={
                            sms?.sendStatus === "accepted"
                              ? sms.deliveryStatus
                              : sms?.sendStatus
                          }
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="mb-1 text-text-muted">WhatsApp</dt>
                      <dd className="flex flex-wrap gap-1">
                        {whatsapp && (
                          <HealthState value={whatsapp.sendStatus} />
                        )}
                        <HealthState
                          value={
                            whatsapp
                              ? whatsapp.sendStatus === "accepted"
                                ? whatsapp.deliveryStatus
                                : whatsapp.sendStatus
                              : record.fallbackState === "pending"
                                ? "pending"
                                : "not_sent"
                          }
                        />
                      </dd>
                    </div>
                  </dl>
                  {(sms?.errorCode || whatsapp?.errorCode) && (
                    <p className="break-all font-mono text-xs">
                      {sms?.errorCode || whatsapp?.errorCode}
                    </p>
                  )}
                  <Link
                    className="inline-block font-semibold text-primary underline underline-offset-4"
                    to={`/admin/system-health/otp/${record.id}`}
                  >
                    {t("health.view_case")}
                  </Link>
                </article>
              );
            })}
          </div>
          {result && (
            <HealthPagination
              page={result.page}
              totalPages={result.totalPages}
              total={result.total}
              change={(page) => setFilters({ ...filters, page })}
            />
          )}
        </>
      )}
    </section>
  );
}
