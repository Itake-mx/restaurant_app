import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Mail, RefreshCw } from "lucide-react";
import AnatomyButton from "../../../components/anatomy/AnatomyButton";
import AnatomyTextField from "../../../components/anatomy/AnatomyTextField";
import { queryKeys } from "../../../config/query.keys";
import {
  manualPaymentsService,
  type CreateManualPayment,
  type ManualPaymentRequest,
} from "../../../service/manual-payments.service";
import { statisticsService } from "../../../service/statistics.service";
import { useErrorHandler } from "../../../hooks/use.error.handler";
import { useToastStore } from "../../../store/toast.store";
import { isValidEmail } from "../../../utils/validation.utils";
import RestaurantAdminDialog from "./RestaurantAdminDialog";

export default function RestaurantPayments({
  restaurant,
  onClose,
}: {
  restaurant: {
    id: string;
    name: string;
    email?: string | null;
    user?: { email?: string | null };
  };
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const addToast = useToastStore((state) => state.addToast);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [recipientEmail, setRecipientEmail] = useState(
    restaurant.email || restaurant.user?.email || "",
  );
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const submitted = useRef<{ fingerprint: string; requestId: string } | null>(
    null,
  );
  const history = useQuery({
    queryKey: queryKeys.payments.manual(restaurant.id),
    queryFn: ({ signal }) => manualPaymentsService.list(restaurant.id, signal),
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15_000,
  });
  const debt = useQuery({
    queryKey: queryKeys.statistics.resource("platform-debt", {
      restaurantId: restaurant.id,
    }),
    queryFn: ({ signal }) =>
      statisticsService.getPlatformDebt(restaurant.id, signal),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const due = Math.max(0, -Number(debt.data?.debtAmount ?? 0));
  const money = (value: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: "currency",
      currency: "MXN",
    }).format(value);
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({
        queryKey: queryKeys.payments.manual(restaurant.id),
      }),
      client.invalidateQueries({
        queryKey: queryKeys.statistics.resource("platform-debt", {
          restaurantId: restaurant.id,
        }),
      }),
      client.invalidateQueries({ queryKey: queryKeys.restaurants.all }),
      client.invalidateQueries({ queryKey: ["system-health", "payments"] }),
    ]);
  };
  const saved = (request: ManualPaymentRequest) => {
    addToast(
      t(
        request.emailStatus === "sent"
          ? "restaurant_billing.email_sent"
          : "restaurant_billing.email_saved_not_sent",
      ),
      request.emailStatus === "sent" ? "success" : "warning",
    );
    void refresh();
  };
  const create = useMutation({
    mutationFn: (data: CreateManualPayment) =>
      manualPaymentsService.create(restaurant.id, data),
    onSuccess: saved,
    onError: (error) => {
      handleError(error);
      void refresh();
    },
  });
  const send = useMutation({
    mutationFn: (id: string) => manualPaymentsService.send(restaurant.id, id),
    onSuccess: saved,
    onError: handleError,
  });
  const paid = useMutation({
    mutationFn: (id: string) =>
      manualPaymentsService.markPaid(restaurant.id, id),
    onSuccess: () => {
      setConfirmId(null);
      addToast(t("restaurant_billing.payment_recorded"), "success");
      void refresh();
    },
    onError: handleError,
  });
  const busy = create.isPending || send.isPending || paid.isPending;
  const pending = history.data?.some((request) => request.status === "pending");
  const loaded =
    !history.isPending &&
    !debt.isPending &&
    history.isFetchedAfterMount &&
    debt.isFetchedAfterMount;
  const failed = history.isError || debt.isError;
  const submit = () => {
    const next: Record<string, string> = {};
    if (!/^\d{5,34}$/.test(accountNumber.trim()))
      next.accountNumber = t("restaurant_billing.account_error");
    if (accountHolder.trim().length < 2)
      next.accountHolder = t("forms.required");
    if (!isValidEmail(recipientEmail.trim()))
      next.recipientEmail = t("forms.invalid_email");
    const number = Number(amount);
    if (
      !amount.trim() ||
      !Number.isFinite(number) ||
      number <= 0 ||
      number > due ||
      Math.abs(number * 100 - Math.round(number * 100)) > 0.00001
    )
      next.amount = t("restaurant_billing.amount_error");
    setErrors(next);
    if (Object.keys(next).length || pending || busy || failed || !loaded)
      return;
    const data = {
      accountNumber: accountNumber.trim(),
      accountHolder: accountHolder.trim(),
      recipientEmail: recipientEmail.trim(),
      amount: number,
    };
    const fingerprint = JSON.stringify(data);
    if (submitted.current?.fingerprint !== fingerprint)
      submitted.current = { fingerprint, requestId: crypto.randomUUID() };
    create.mutate({ ...data, requestId: submitted.current.requestId });
  };
  return (
    <RestaurantAdminDialog
      title={`${t("restaurant_billing.payments")} · ${restaurant.name}`}
      onClose={onClose}
      busy={busy}
    >
      {!loaded ? (
        <p role="status">{t("common.loading")}</p>
      ) : failed ? (
        <div role="alert">
          <p>{t("restaurant_billing.load_error")}</p>
          <AnatomyButton
            onClick={() => {
              void history.refetch();
              void debt.refetch();
            }}
          >
            {t("orders.retry_detail")}
          </AnatomyButton>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-surface-muted p-4">
            <p className="text-sm text-text-muted">
              {t("statistics.platform_debt")}
            </p>
            <p className="text-3xl font-bold text-primary">{money(due)}</p>
            <p className="mt-2 text-xs text-text-muted">
              {t("restaurant_billing.balance_help")}
            </p>
            <AnatomyButton
              variant="ghost"
              onClick={() => void refresh()}
              disabled={busy}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              {t("statistics.dashboard.refresh_balance")}
            </AnatomyButton>
          </section>
          {pending ? (
            <p
              role="status"
              className="rounded-control bg-surface-muted p-3 text-sm"
            >
              {t("restaurant_billing.pending_exists")}
            </p>
          ) : due <= 0 ? (
            <p className="text-success">{t("statistics.dashboard.no_debt")}</p>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <h3 className="font-bold">
                {t("restaurant_billing.new_request")}
              </h3>
              <fieldset
                disabled={busy}
                className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2"
              >
                <AnatomyTextField
                  label={t("restaurant_billing.account_number")}
                  value={accountNumber}
                  inputMode="numeric"
                  maxLength={34}
                  required
                  onChange={(event) => setAccountNumber(event.target.value)}
                  error={errors.accountNumber}
                />
                <AnatomyTextField
                  label={t("restaurant_billing.account_holder")}
                  value={accountHolder}
                  maxLength={160}
                  required
                  onChange={(event) => setAccountHolder(event.target.value)}
                  error={errors.accountHolder}
                />
                <AnatomyTextField
                  label={t("restaurant_billing.amount")}
                  type="number"
                  min="0.01"
                  max={due}
                  step="0.01"
                  value={amount}
                  placeholder={due.toFixed(2)}
                  required
                  onChange={(event) => setAmount(event.target.value)}
                  error={errors.amount}
                />
                <AnatomyTextField
                  label={t("restaurant_billing.recipient")}
                  type="email"
                  value={recipientEmail}
                  maxLength={254}
                  required
                  onChange={(event) => setRecipientEmail(event.target.value)}
                  error={errors.recipientEmail}
                />
              </fieldset>
              <AnatomyButton
                type="submit"
                isLoading={create.isPending}
                disabled={busy}
              >
                <Mail className="mr-2 h-4 w-4" />
                {t("restaurant_billing.save_and_email")}
              </AnatomyButton>
            </form>
          )}
          <section className="space-y-3">
            <h3 className="font-bold">{t("restaurant_billing.history")}</h3>
            {history.data?.length === 0 && (
              <p className="text-sm text-text-muted">
                {t("restaurant_billing.no_requests")}
              </p>
            )}
            {history.data?.map((request) => (
              <article
                key={request.id}
                className="space-y-3 rounded-2xl border border-border p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{money(Number(request.amount))}</strong>
                  <span
                    className={
                      request.status === "paid"
                        ? "text-success"
                        : "text-text-muted"
                    }
                  >
                    {t(`restaurant_billing.status_${request.status}`)}
                  </span>
                </div>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-text-muted">
                      {t("restaurant_billing.account_number")}
                    </dt>
                    <dd className="break-all">{request.accountNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">
                      {t("restaurant_billing.account_holder")}
                    </dt>
                    <dd>{request.accountHolder}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">
                      {t("restaurant_billing.recipient")}
                    </dt>
                    <dd className="break-all">{request.recipientEmail}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">
                      {t("restaurant_billing.email_status")}
                    </dt>
                    <dd>
                      {t(`restaurant_billing.email_${request.emailStatus}`)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">
                      {t("restaurant_billing.created")}
                    </dt>
                    <dd>
                      {new Date(request.createdAt).toLocaleString(
                        i18n.language,
                      )}
                    </dd>
                  </div>
                  {request.paidAt && (
                    <div>
                      <dt className="text-text-muted">
                        {t("restaurant_billing.paid_date")}
                      </dt>
                      <dd>
                        {new Date(request.paidAt).toLocaleString(i18n.language)}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="break-all text-xs text-text-muted">
                  {t("restaurant_billing.reference")}: {request.id}
                </p>
                {request.status === "pending" && (
                  <div className="space-y-3">
                    {(request.emailStatus === "failed" ||
                      request.emailStatus === "pending" ||
                      request.emailStatus === "sending") && (
                      <AnatomyButton
                        variant="secondary"
                        disabled={
                          busy ||
                          (request.emailStatus === "sending" &&
                            !!request.emailAttemptedAt &&
                            history.dataUpdatedAt -
                              new Date(request.emailAttemptedAt).getTime() <
                              600_000)
                        }
                        isLoading={
                          send.isPending && send.variables === request.id
                        }
                        onClick={() => send.mutate(request.id)}
                      >
                        {t("restaurant_billing.retry_email")}
                      </AnatomyButton>
                    )}
                    <label className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={confirmId === request.id}
                        disabled={busy}
                        onChange={(event) =>
                          setConfirmId(event.target.checked ? request.id : null)
                        }
                        className="h-5 w-5 accent-primary"
                      />
                      <span>{t("restaurant_billing.confirm_deposit")}</span>
                    </label>
                    {confirmId === request.id && (
                      <AnatomyButton
                        disabled={busy}
                        isLoading={paid.isPending}
                        onClick={() => paid.mutate(request.id)}
                      >
                        {t("restaurant_billing.mark_paid")}
                      </AnatomyButton>
                    )}
                  </div>
                )}
              </article>
            ))}
          </section>
        </div>
      )}
    </RestaurantAdminDialog>
  );
}
