import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LifeBuoy, RefreshCw, Search } from "lucide-react";
import BasePageLayout from "../../components/layout/BaseLayout";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import { useSupport } from "../../hooks/support/use.support";
import type { SupportFilters } from "../../service/support.service";
import SupportStatusBadge from "./SupportStatusBadge";
import { supportDate, supportStatuses } from "./support.utils";

export default function SupportPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<SupportFilters>({
    status: "pending",
    page: 1,
    limit: 20,
  });
  const [search, setSearch] = useState("");
  const { list } = useSupport(filters);
  const controlClass =
    "min-h-11 rounded-control border border-border bg-background-card px-3 text-text-main w-full";
  const result = list.data;
  return (
    <BasePageLayout
      title={t("support.title")}
      subtitle={t("support.subtitle")}
      headerActions={
        <AnatomyButton
          variant="secondary"
          isLoading={list.isFetching}
          onClick={() => void list.refetch()}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          {t("support.refresh")}
        </AnatomyButton>
      }
      isLoading={list.isLoading}
      emptyIcon={LifeBuoy}
      isEmpty={!list.isError && result?.total === 0}
      emptyLabel={t("support.empty")}
      renderControls={
        <div className="grid w-full gap-4 lg:grid-cols-[2fr_1fr_1fr]">
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters({
                ...filters,
                page: 1,
                search: search.trim() || undefined,
              });
            }}
          >
            <label className="min-w-0 flex-1 text-sm text-text-muted">
              {t("support.search")}
              <input
                className={controlClass}
                maxLength={100}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("support.search_placeholder")}
              />
            </label>
            <AnatomyButton
              variant="secondary"
              type="submit"
              aria-label={t("support.search")}
            >
              <Search className="h-4 w-4" />
            </AnatomyButton>
          </form>
          <label className="text-sm text-text-muted">
            {t("support.status_label")}
            <select
              className={controlClass}
              value={filters.status ?? ""}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  page: 1,
                  status:
                    (event.target.value as SupportFilters["status"]) ||
                    undefined,
                })
              }
            >
              <option value="">{t("support.all_statuses")}</option>
              {supportStatuses.map((status) => (
                <option key={status} value={status}>
                  {t(`support.status.${status}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-text-muted">
            {t("support.source_label")}
            <select
              className={controlClass}
              value={filters.source ?? ""}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  page: 1,
                  source:
                    (event.target.value as SupportFilters["source"]) ||
                    undefined,
                })
              }
            >
              <option value="">{t("support.all_sources")}</option>
              <option value="customer_mobile">
                {t("support.source.customer_mobile")}
              </option>
              <option value="courier_mobile">
                {t("support.source.courier_mobile")}
              </option>
            </select>
          </label>
        </div>
      }
    >
      {list.isError ? (
        <div
          role="alert"
          className="rounded-card border border-danger/30 p-6 text-danger"
        >
          {t("support.load_error")}{" "}
          <AnatomyButton
            variant="secondary"
            onClick={() => void list.refetch()}
          >
            {t("support.retry")}
          </AnatomyButton>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-text-muted" role="status">
            {t("support.total", { count: result?.total ?? 0 })}
          </p>
          <div className="grid gap-4 xl:grid-cols-2">
            {result?.items.map((request) => (
              <article
                key={request.id}
                className="min-w-0 rounded-card border border-border bg-background-card p-5 space-y-3"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-mono text-sm text-text-muted">
                    {request.referenceCode}
                  </span>
                  <SupportStatusBadge status={request.status} />
                </div>
                <p className="text-xs font-bold uppercase tracking-wide text-primary">
                  {t(`support.source.${request.source}`)}
                </p>
                <h2 className="break-words text-lg font-bold">
                  {request.contactName}
                </h2>
                <p className="line-clamp-2 break-words text-sm text-text-muted">
                  {request.preview}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <time
                    className="text-xs text-text-muted"
                    dateTime={request.createdAt}
                  >
                    {supportDate(request.createdAt, i18n.language)} · CDMX
                  </time>
                  <AnatomyButton
                    variant="secondary"
                    onClick={() =>
                      navigate(`/admin/help-feedback/${request.id}`)
                    }
                  >
                    {t("support.view")}
                  </AnatomyButton>
                </div>
              </article>
            ))}
          </div>
          {result && result.total > 0 && (
            <nav
              aria-label={t("support.pagination")}
              className="mt-6 flex flex-wrap items-center justify-between gap-3"
            >
              <AnatomyButton
                variant="secondary"
                disabled={filters.page <= 1 || list.isFetching}
                onClick={() =>
                  setFilters({ ...filters, page: filters.page - 1 })
                }
              >
                {t("support.previous")}
              </AnatomyButton>
              <span className="text-sm text-text-muted">
                {t("support.page", {
                  page: result.page,
                  total: Math.max(1, result.totalPages),
                })}
              </span>
              <AnatomyButton
                variant="secondary"
                disabled={filters.page >= result.totalPages || list.isFetching}
                onClick={() =>
                  setFilters({ ...filters, page: filters.page + 1 })
                }
              >
                {t("support.next")}
              </AnatomyButton>
            </nav>
          )}
        </>
      )}
    </BasePageLayout>
  );
}
