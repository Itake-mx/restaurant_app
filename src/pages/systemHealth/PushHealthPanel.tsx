import { HealthPagination, HealthState } from "./HealthComponents";
import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import { useErrorHandler } from "../../hooks/use.error.handler";
import {
  systemHealthService,
  type PushDispatch,
  type PushProfile,
} from "../../service/system-health.service";
import {
  card,
  control,
  healthDate,
  useSystemHealthAccess,
} from "./health.shared";

export default function PushHealthPanel() {
  const { t, i18n } = useTranslation();
  const allowed = useSystemHealthAccess();
  const { handleError } = useErrorHandler();
  const client = useQueryClient();
  const [profile, setProfile] = useState<PushProfile>("customer");
  const [phone, setPhone] = useState("");
  const [search, setSearch] = useState<{
    phone: string;
    profile: PushProfile;
  } | null>(null);
  const [userId, setUserId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"normal" | "high">("normal");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PushDispatch | null>(null);
  const request = useRef<{ signature: string; id: string } | null>(null);
  const recipients = useQuery({
    queryKey: ["system-health", "recipients", search],
    queryFn: ({ signal }) =>
      systemHealthService.recipients(search!.phone, search!.profile, signal),
    enabled: allowed && !!search,
  });
  const history = useQuery({
    queryKey: ["system-health", "push-history", page],
    queryFn: ({ signal }) => systemHealthService.pushHistory(page, signal),
    enabled: allowed,
    refetchInterval: 30_000,
  });
  const send = useMutation({
    mutationFn: systemHealthService.sendPush,
    retry: false,
    onSuccess: (row) => {
      setResult(row);
      void client.invalidateQueries({
        queryKey: ["system-health", "push-history"],
      });
    },
    onError: handleError,
  });
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (
      !allowed ||
      send.isPending ||
      result ||
      !userId ||
      !title.trim() ||
      !body.trim()
    )
      return;
    const payload = {
      userId,
      title: title.trim(),
      body: body.trim(),
      priority,
    };
    const signature = JSON.stringify(payload);
    if (request.current?.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    try {
      await send.mutateAsync({ ...payload, requestId: request.current!.id });
    } catch {
      /* Keep the request ID: retrying an interrupted request cannot send twice. */
    }
  }
  const selected = recipients.data?.find(
    (recipient) => recipient.id === userId,
  );
  return (
    <section className="space-y-6">
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
        <div className={`${card} space-y-4`}>
          <h2 className="text-lg font-bold">{t("health.push_title")}</h2>
          <p className="text-sm text-text-muted">{t("health.push_notice")}</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setUserId("");
              setResult(null);
              request.current = null;
              setSearch({ phone: phone.trim(), profile });
            }}
            className="space-y-3"
          >
            <label className="block text-sm">
              {t("health.profile")}
              <select
                className={control}
                value={profile}
                disabled={send.isPending}
                onChange={(event) => {
                  setProfile(event.target.value as PushProfile);
                  setSearch(null);
                  setUserId("");
                  setResult(null);
                  request.current = null;
                }}
              >
                <option value="customer">{t("health.customer")}</option>
                <option value="driver">{t("health.driver")}</option>
              </select>
            </label>
            <label className="block text-sm">
              {t("health.phone")}
              <input
                type="tel"
                maxLength={30}
                className={control}
                value={phone}
                disabled={send.isPending}
                onChange={(event) => setPhone(event.target.value)}
                placeholder={t("health.phone_placeholder")}
              />
            </label>
            <AnatomyButton
              type="submit"
              variant="secondary"
              isLoading={recipients.isFetching}
              disabled={send.isPending || phone.replace(/\D/g, "").length < 4}
            >
              {t("health.search_recipient")}
            </AnatomyButton>
          </form>
          {recipients.isError && <p role="alert">{t("health.load_error")}</p>}
          {search && recipients.data?.length === 0 && (
            <p role="status">{t("health.no_recipients")}</p>
          )}
          {!!recipients.data?.length && (
            <label className="block text-sm">
              {t("health.recipient")}
              <select
                className={control}
                value={userId}
                disabled={send.isPending || !!result}
                onChange={(event) => setUserId(event.target.value)}
              >
                <option value="">{t("health.select_recipient")}</option>
                {recipients.data.map((recipient) => (
                  <option key={recipient.id} value={recipient.id}>
                    {recipient.phone} · {recipient.name}{" "}
                    {!recipient.hasDevice ? `(${t("health.no_device")})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <p className="rounded-control bg-primary/10 p-3 text-sm">
              {t("health.selected_recipient", {
                phone: selected.phone,
                name: selected.name,
              })}
            </p>
          )}
        </div>
        <form
          onSubmit={(event) => void submit(event)}
          className={`${card} space-y-4`}
        >
          <h2 className="text-lg font-bold">{t("health.compose")}</h2>
          <label className="block text-sm">
            {t("health.push_message_title")}
            <input
              className={control}
              required
              maxLength={120}
              disabled={send.isPending || !!result}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            {t("health.push_body")}
            <textarea
              className={`${control} p-3`}
              rows={5}
              required
              maxLength={1000}
              disabled={send.isPending || !!result}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            {t("health.priority")}
            <select
              className={control}
              disabled={send.isPending || !!result}
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as "normal" | "high")
              }
            >
              <option value="normal">{t("health.normal")}</option>
              <option value="high">{t("health.high")}</option>
            </select>
          </label>
          <AnatomyButton
            type="submit"
            fullWidth
            isLoading={send.isPending}
            disabled={!userId || !title.trim() || !body.trim() || !!result}
          >
            {t("health.send_push")}
          </AnatomyButton>
          {send.isError && (
            <p role="alert" className="text-sm">
              {t("health.send_error")}
            </p>
          )}
          {result && (
            <div
              role="status"
              className="space-y-2 rounded-control bg-surface-muted p-4"
            >
              <HealthState value={result.status} />
              {result.errorCode && (
                <p className="break-all font-mono text-xs">
                  {result.errorCode}
                </p>
              )}
              {result.messageId && (
                <p className="break-all font-mono text-xs">
                  {result.messageId}
                </p>
              )}
              <p className="text-sm text-text-muted">
                {t("health.push_notice")}
              </p>
              <AnatomyButton
                type="button"
                variant="secondary"
                onClick={() => {
                  setResult(null);
                  send.reset();
                  request.current = null;
                  setTitle("");
                  setBody("");
                }}
              >
                {t("health.new_notification")}
              </AnatomyButton>
            </div>
          )}
        </form>
      </div>
      <section className={`${card} space-y-4`}>
        <div className="flex flex-wrap justify-between gap-3">
          <h2 className="text-lg font-bold">{t("health.push_history")}</h2>
          <AnatomyButton
            variant="secondary"
            isLoading={history.isFetching}
            onClick={() => void history.refetch()}
          >
            {t("health.refresh")}
          </AnatomyButton>
        </div>
        {history.isError ? (
          <p role="alert">{t("health.load_error")}</p>
        ) : history.isLoading ? (
          <p>{t("health.loading")}</p>
        ) : history.data?.items.length === 0 ? (
          <p>{t("health.no_history")}</p>
        ) : (
          history.data?.items.map((row) => (
            <article
              key={row.id}
              className="space-y-2 border-b border-border pb-4 last:border-0"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-bold">
                  {row.phone} · {t(`health.${row.profile}`)}
                </p>
                <HealthState value={row.status} />
              </div>
              <p className="font-semibold">{row.title}</p>
              <p className="whitespace-pre-wrap break-words text-sm">
                {row.body}
              </p>
              <p className="text-xs text-text-muted">
                {row.actorName} · {healthDate(row.createdAt, i18n.language)} ·{" "}
                {t("health.priority")}: {t(`health.${row.priority}`)}
              </p>
              {(row.errorCode || row.messageId) && (
                <p className="break-all font-mono text-xs">
                  {row.errorCode || row.messageId}
                </p>
              )}
            </article>
          ))
        )}
        {history.data && (
          <HealthPagination
            page={history.data.page}
            totalPages={history.data.totalPages}
            total={history.data.total}
            change={setPage}
          />
        )}
      </section>
    </section>
  );
}
