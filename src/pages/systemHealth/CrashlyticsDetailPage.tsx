import { useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { useConfirm } from "../../hooks/use.confirm.modal";
import {
  crashlyticsService,
  type CrashFilters,
  type CrashFrame,
  type CrashState,
} from "../../service/crashlytics.service";
import {
  card,
  control,
  healthDate,
  useSystemHealthAccess,
} from "./health.shared";
import { CrashError } from "./CrashlyticsPage";
import { crashSearch, defaultCrashFilters, readCrashFilters } from "./crashlytics.shared";
function Frames({ frames }: { frames: CrashFrame[] }) {
  return (
    <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-control bg-surface-muted p-3 text-xs">
      {frames
        .map(
          (f, i) =>
            `${i}  ${f.symbol || f.library || "—"}${f.file ? ` (${f.file}${f.line !== null ? `:${f.line}` : ""})` : ""}`,
        )
        .join("\n") || "—"}
    </pre>
  );
}
export default function CrashlyticsDetailPage() {
  const { issueId = "" } = useParams();
  const [params] = useSearchParams();
  const { t, i18n } = useTranslation();
  const allowed = useSystemHealthAccess();
  const client = useQueryClient();
  const { confirm } = useConfirm();
  const [defaults] = useState(defaultCrashFilters);
  const query: CrashFilters = readCrashFilters(params, defaults);
  const [selected, setSelected] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [nextState, setNextState] = useState<CrashState | null>(null);
  const detail = useInfiniteQuery({
    queryKey: ["system-health", "crashlytics", "detail", issueId, query],
    queryFn: ({ signal, pageParam }) =>
      crashlyticsService.detail(
        issueId,
        { ...query, pageToken: pageParam },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextPageToken || undefined,
    enabled: allowed && !!issueId,
    retry: false,
  });
  const notes = useInfiniteQuery({
    queryKey: [
      "system-health",
      "crashlytics",
      "notes",
      issueId,
      query.profile,
      query.platform,
    ],
    queryFn: ({ signal, pageParam }) =>
      crashlyticsService.notes(issueId, query, signal, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextPageToken || undefined,
    enabled: allowed && !!issueId,
    retry: false,
  });
  const event = useQuery({
    queryKey: [
      "system-health",
      "crashlytics",
      "event",
      query.profile,
      query.platform,
      selected,
    ],
    queryFn: ({ signal }) => crashlyticsService.event(selected!, query, signal),
    enabled: allowed && !!selected,
    retry: false,
  });
  const update = useMutation({
    mutationFn: (state: CrashState) =>
      crashlyticsService.state(issueId, query, state),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["system-health", "crashlytics"] }),
    retry: false,
  });
  const addNote = useMutation({
    mutationFn: () => crashlyticsService.addNote(issueId, query, body),
    onSuccess: () => {
      setBody("");
      void client.invalidateQueries({
        queryKey: ["system-health", "crashlytics", "notes", issueId],
      });
    },
    retry: false,
  });
  const issue = detail.data?.pages[0]?.issue;
  const busy = update.isPending || addNote.isPending;
  return (
    <BasePageLayout
      title={t("health.crash.detail")}
      subtitle={t("health.crash.description")}
    >
      <div className="space-y-5">
        <Link
          className="inline-block text-sm font-semibold text-primary underline"
          to={`/admin/system-health/crashlytics?${crashSearch(query)}`}
        >
          {t("health.crash.back")}
        </Link>
        {detail.isError ? (
          <CrashError error={detail.error} />
        ) : detail.isPending ? (
          <p role="status">{t("health.loading")}</p>
        ) : (
          issue && (
            <>
              <section className={`${card} space-y-3`}>
                <p className="text-xs font-semibold">
                  {query.profile === "driver"
                    ? t("health.driver")
                    : t("health.customer")}{" "}
                  · {query.platform === "ios" ? "iOS" : "Android"} ·{" "}
                  {t(`health.crash.types.${issue.errorType}`, {
                    defaultValue: issue.errorType,
                  })}
                </p>
                <h2 className="break-words text-xl font-bold">{issue.title}</h2>
                <p className="break-words text-text-muted">{issue.subtitle}</p>
                <p className="font-mono text-xs">{issue.id}</p>
                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <p>
                    {t("health.crash.first_seen")}:{" "}
                    {healthDate(issue.firstSeenTime, i18n.language)}
                  </p>
                  <p>
                    {t("health.crash.last_seen")}:{" "}
                    {healthDate(issue.lastSeenTime, i18n.language)}
                  </p>
                  <p>
                    {t("health.crash.first_version")}:{" "}
                    {issue.firstSeenVersion || "—"}
                  </p>
                  <p>
                    {t("health.crash.last_version")}:{" "}
                    {issue.lastSeenVersion || "—"}
                  </p>
                </div>
                <p className="font-semibold">
                  {t("health.crash.state")}:{" "}
                  {t(`health.crash.states.${issue.state}`, {
                    defaultValue: issue.state,
                  })}
                </p>
                <form
                  className="flex flex-wrap items-end gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!nextState) return;
                    confirm({
                      title: t("health.crash.change_state"),
                      message: t(
                        nextState === "MUTED"
                          ? "health.crash.mute_confirm"
                          : "health.crash.state_confirm",
                        { state: t(`health.crash.states.${nextState}`) },
                      ),
                      variant: "warning",
                      onConfirm: () =>
                        update.mutateAsync(nextState).then(() => undefined),
                    });
                  }}
                >
                  <label className="text-sm">
                    {t("health.crash.new_state")}
                    <select
                      value={
                        nextState ??
                        (issue.state === "STATE_UNSPECIFIED"
                          ? "OPEN"
                          : issue.state)
                      }
                      className={control}
                      disabled={busy}
                      onChange={(e) =>
                        setNextState(e.target.value as CrashState)
                      }
                    >
                      {(["OPEN", "CLOSED", "MUTED"] as const).map((state) => (
                        <option key={state} value={state}>
                          {t(`health.crash.states.${state}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <AnatomyButton
                    type="submit"
                    disabled={busy || !nextState || nextState === issue.state}
                    isLoading={update.isPending}
                  >
                    {t("health.crash.change_state")}
                  </AnatomyButton>
                </form>
                <p className="text-xs text-text-muted">
                  {t("health.crash.firebase_sync")}
                </p>
                {update.isError && <CrashError error={update.error} />}
              </section>
              <section className={`${card} space-y-4`}>
                <h2 className="text-lg font-bold">
                  {t("health.crash.events")}
                </h2>
                <p className="text-xs text-text-muted">
                  {t("health.crash.event_help")}
                </p>
                {detail.data.pages
                  .flatMap((page) => page.events)
                  .map((crash) => (
                    <button
                      type="button"
                      key={crash.id}
                      className={`block w-full space-y-1 rounded-control border p-3 text-left text-sm ${selected === crash.id ? "border-primary bg-surface-muted" : "border-border"}`}
                      onClick={() => setSelected(crash.id)}
                    >
                      <p className="font-semibold">
                        {healthDate(crash.eventTime, i18n.language)} ·{" "}
                        {crash.version || "—"}
                      </p>
                      <p>
                        {crash.device || "—"} · {crash.operatingSystem || "—"}
                      </p>
                    </button>
                  ))}
                {detail.data.pages.every(
                  (page) => page.events.length === 0,
                ) && <p>{t("health.crash.no_events")}</p>}
                {detail.hasNextPage && (
                  <AnatomyButton
                    variant="secondary"
                    isLoading={detail.isFetchingNextPage}
                    onClick={() => void detail.fetchNextPage()}
                  >
                    {t("health.crash.more")}
                  </AnatomyButton>
                )}
              </section>
            </>
          )
        )}
        {selected && (
          <section className={`${card} space-y-4`}>
            <h2 className="text-lg font-bold">{t("health.crash.technical")}</h2>
            {event.isError ? (
              <CrashError error={event.error} />
            ) : event.isPending ? (
              <p role="status">{t("health.loading")}</p>
            ) : (
              <>
                <p className="text-sm">
                  {event.data.device || "—"} ·{" "}
                  {event.data.operatingSystem || "—"} ·{" "}
                  {event.data.version || "—"}
                </p>
                {event.data.exceptions.map((error, i) => (
                  <div key={`exception-${i}`}>
                    <h3 className="break-words font-semibold">{error.title}</h3>
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {error.message}
                    </p>
                    <Frames frames={error.frames} />
                  </div>
                ))}
                {event.data.errors.map((error, i) => (
                  <div key={`error-${i}`}>
                    <h3 className="font-semibold">{error.title}</h3>
                    <Frames frames={error.frames} />
                  </div>
                ))}
                {event.data.threads.map((thread, i) => (
                  <details key={`thread-${i}`} open={thread.blamed}>
                    <summary className="cursor-pointer font-semibold">
                      {thread.name || t("health.crash.thread")}
                      {thread.blamed ? ` · ${t("health.crash.blamed")}` : ""}
                    </summary>
                    <Frames frames={thread.frames} />
                  </details>
                ))}
                {event.data.exceptions.length +
                  event.data.errors.length +
                  event.data.threads.length ===
                  0 && (
                  <p className="text-sm text-text-muted">
                    {t("health.crash.no_stack")}
                  </p>
                )}
                <h3 className="font-bold">{t("health.crash.logs")}</h3>
                <p className="text-xs text-text-muted">
                  {t("health.crash.logs_help")}
                </p>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-control bg-surface-muted p-3 text-xs">
                  {event.data.logs
                    .map(
                      (log) =>
                        `${healthDate(log.time, i18n.language)}  ${log.message}`,
                    )
                    .join("\n") || t("health.crash.no_logs")}
                </pre>
              </>
            )}
          </section>
        )}
        {issue && (
          <section className={`${card} space-y-4`}>
            <h2 className="text-lg font-bold">{t("health.crash.notes")}</h2>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (body.trim() && !busy) addNote.mutate();
              }}
            >
              <label className="block text-sm">
                {t("health.crash.comment")}
                <textarea
                  className={`${control} min-h-28 py-3`}
                  value={body}
                  maxLength={2000}
                  required
                  disabled={busy}
                  onChange={(e) => {
                    setBody(e.target.value);
                    addNote.reset();
                  }}
                />
              </label>
              <AnatomyButton
                type="submit"
                disabled={busy || !body.trim()}
                isLoading={addNote.isPending}
              >
                {t("health.crash.add_note")}
              </AnatomyButton>
            </form>
            {addNote.isError && (
              <>
                <CrashError error={addNote.error} />
                <p className="text-xs text-text-muted">
                  {t("health.crash.note_uncertain")}
                </p>
                <AnatomyButton
                  variant="secondary"
                  onClick={() => void notes.refetch()}
                >
                  {t("health.refresh")}
                </AnatomyButton>
              </>
            )}
            {notes.isError ? (
              <CrashError error={notes.error} />
            ) : notes.isPending ? (
              <p role="status">{t("health.loading")}</p>
            ) : (
              <>
                {notes.data.pages
                  .flatMap((page) => page.items)
                  .map((note) => (
                    <article
                      key={note.id}
                      className="space-y-2 rounded-control border border-border p-3"
                    >
                      <p className="whitespace-pre-wrap break-words text-sm">
                        {note.body}
                      </p>
                      <p className="break-words text-xs text-text-muted">
                        {note.author} ·{" "}
                        {healthDate(note.createdAt, i18n.language)}
                      </p>
                    </article>
                  ))}
                {notes.data.pages.every((page) => page.items.length === 0) && (
                  <p className="text-sm text-text-muted">
                    {t("health.crash.no_notes")}
                  </p>
                )}
                {notes.hasNextPage && (
                  <AnatomyButton
                    variant="secondary"
                    isLoading={notes.isFetchingNextPage}
                    onClick={() => void notes.fetchNextPage()}
                  >
                    {t("health.crash.more")}
                  </AnatomyButton>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </BasePageLayout>
  );
}
