import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Mail, RefreshCw, Store, Wallet } from "lucide-react";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import RestaurantPayments from "../restaurants/components/RestaurantPayments";
import {
  systemHealthService,
  type HealthPaymentRestaurant,
  type HealthPaymentsFilters,
} from "../../service/system-health.service";
import { card, control, useSystemHealthAccess } from "./health.shared";
import { HealthPagination } from "./HealthComponents";

export default function PaymentsHealthPanel() {
  const { t, i18n } = useTranslation();
  const allowed = useSystemHealthAccess();
  const [filters, setFilters] = useState<HealthPaymentsFilters>({
    page: 1,
    limit: 20,
    balance: "all",
  });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<HealthPaymentRestaurant | null>(
    null,
  );
  const query = useQuery({
    queryKey: ["system-health", "payments", filters],
    queryFn: ({ signal }) => systemHealthService.payments(filters, signal),
    enabled: allowed,
    refetchInterval: 30_000,
  });
  const result = query.data;
  const money = (amount: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: "currency",
      currency: "MXN",
    }).format(amount);
  return (
    <section className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`${card} md:col-span-1`}>
          <Wallet className="mb-3 h-6 w-6 text-primary" />
          <h2 className="font-bold">{t("health.payments.total_due")}</h2>
          <p
            className="mt-3 text-3xl font-bold text-primary"
            aria-live="polite"
          >
            {result ? money(result.totals.totalDebt) : "—"}
          </p>
          <p className="mt-2 text-xs text-text-muted">
            {t("health.payments.total_help")}
          </p>
        </div>
        <div className={card}>
          <h2 className="font-bold">{t("health.payments.restaurants")}</h2>
          <p className="mt-3 text-3xl font-bold">
            {result?.totals.restaurantsCount ?? "—"}
          </p>
          <p className="mt-2 text-sm text-text-muted">
            {t("health.payments.all_restaurants_help")}
          </p>
        </div>
        <div className={card}>
          <h2 className="font-bold">{t("health.payments.outstanding")}</h2>
          <p className="mt-3 text-3xl font-bold">
            {result?.totals.outstandingCount ?? "—"}
          </p>
          <p className="mt-2 text-sm text-text-muted">
            {t("health.payments.balance_help")}
          </p>
        </div>
      </div>
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{t("health.payments.title")}</h2>
            <p className="mt-1 text-sm text-text-muted">
              {t("health.payments.description")}
            </p>
          </div>
          <AnatomyButton
            variant="secondary"
            isLoading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            {t("health.refresh")}
          </AnatomyButton>
        </div>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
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
            <label className="min-w-0 flex-1 text-sm">
              {t("health.payments.search")}
              <input
                className={control}
                value={search}
                maxLength={100}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("health.payments.search_placeholder")}
              />
            </label>
            <AnatomyButton type="submit" variant="secondary">
              {t("health.search")}
            </AnatomyButton>
          </form>
          <label className="text-sm">
            {t("health.payments.balance_filter")}
            <select
              className={control}
              value={filters.balance}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  page: 1,
                  balance: event.target.value as "all" | "outstanding",
                })
              }
            >
              <option value="all">{t("health.payments.all")}</option>
              <option value="outstanding">
                {t("health.payments.only_outstanding")}
              </option>
            </select>
          </label>
        </div>
      </div>
      {query.isError ? (
        <div role="alert" className={card}>
          {t("health.load_error")}
        </div>
      ) : query.isLoading ? (
        <p role="status">{t("health.loading")}</p>
      ) : (
        <>
          {result?.items.length === 0 && (
            <div className={card}>{t("health.payments.empty")}</div>
          )}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {result?.items.map((restaurant) => (
              <article
                key={restaurant.id}
                className={`${card} flex flex-col gap-4`}
              >
                <div className="flex items-start gap-3">
                  {restaurant.logoUrl ? (
                    <img
                      src={restaurant.logoUrl}
                      alt=""
                      loading="lazy"
                      className="h-12 w-12 rounded-control object-cover"
                    />
                  ) : (
                    <Store className="h-12 w-12 shrink-0 rounded-control bg-surface-muted p-2 text-text-muted" />
                  )}
                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-bold">
                      {restaurant.name}
                    </h3>
                    <p className="break-all text-sm text-text-muted">
                      {restaurant.email ||
                        restaurant.ownerEmail ||
                        t("health.payments.no_email")}
                    </p>
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-sm text-text-muted">
                    {t("health.payments.restaurant_due")}
                  </p>
                  <p
                    className={`mt-1 text-2xl font-bold ${restaurant.debtAmount > 0 ? "text-primary" : "text-text-muted"}`}
                  >
                    {money(restaurant.debtAmount)}
                  </p>
                  {restaurant.debtAmount === 0 && (
                    <p className="mt-1 text-sm text-success">
                      {t("health.payments.no_debt")}
                    </p>
                  )}
                </div>
                <AnatomyButton
                  variant="secondary"
                  fullWidth
                  onClick={() => setSelected(restaurant)}
                >
                  <Mail className="mr-2 h-4 w-4" />
                  {t("health.payments.manage")}
                </AnatomyButton>
              </article>
            ))}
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
      {selected && allowed && (
        <RestaurantPayments
          key={selected.id}
          restaurant={{
            id: selected.id,
            name: selected.name,
            email: selected.email,
            user: { email: selected.ownerEmail },
          }}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
