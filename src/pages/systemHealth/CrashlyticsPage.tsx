import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { AppError } from "../../data/models/api/api.types";
import {
  crashlyticsService,
  type CrashFilters,
  type CrashScope,
} from "../../service/crashlytics.service";
import { crashSearch, readCrashFilters } from "./crashlytics.shared";
import {
  card,
  control,
  healthDate,
  useSystemHealthAccess,
} from "./health.shared";
export function CrashError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const code = error instanceof AppError ? error.errorCode : undefined;
  return (
    <div
      role="alert"
      className={`${card} border-danger/30 bg-danger-surface text-danger`}
    >
      <p>
        {t(`health.crash.errors.${code}`, {
          defaultValue: t("health.crash.errors.CRASHLYTICS_UNAVAILABLE"),
        })}
      </p>
      {code && <p className="mt-2 font-mono text-xs">{code}</p>}
    </div>
  );
}
const localTime = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export default function CrashlyticsPage() {
  const { t, i18n } = useTranslation();
  const allowed = useSystemHealthAccess();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState<CrashFilters>(() =>
    readCrashFilters(params),
  );
  const [draft, setDraft] = useState(filters);
  const [tokens, setTokens] = useState<string[]>([]);
  const apps = useQuery({
    queryKey: ["system-health", "crashlytics", "apps", filters.profile],
    queryFn: ({ signal }) => crashlyticsService.apps(filters.profile, signal),
    enabled: allowed,
    retry: false,
    staleTime: 300_000,
  });
  const hasApp =
    apps.data?.some((app) => app.platform === filters.platform) === true;
  const issues = useQuery({
    queryKey: ["system-health", "crashlytics", "issues", filters],
    queryFn: ({ signal }) => crashlyticsService.issues(filters, signal),
    enabled: allowed && hasApp,
    retry: false,
  });
  return (
    <BasePageLayout
      title={t("health.crash.title")}
      subtitle={t("health.crash.description")}
    >
      <div className="space-y-5">
        <form
          className={`${card} space-y-4`}
          onSubmit={(e) => {
            e.preventDefault();
            setFilters({ ...draft, pageToken: undefined });
            setTokens([]);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm">
              {t("health.crash.application")}
              <select
                className={control}
                value={draft.profile}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    profile: e.target.value as CrashScope["profile"],
                  })
                }
              >
                <option value="customer">{t("health.customer")}</option>
                <option value="driver">{t("health.driver")}</option>
              </select>
            </label>
            <label className="text-sm">
              {t("health.crash.platform")}
              <select
                className={control}
                value={draft.platform}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    platform: e.target.value as CrashScope["platform"],
                  })
                }
              >
                <option value="android">Android</option>
                <option value="ios">iOS</option>
              </select>
            </label>
            <label className="text-sm">
              {t("health.crash.version")}
              <input
                className={control}
                value={draft.version ?? ""}
                maxLength={100}
                placeholder="1.2.3 (456)"
                onChange={(e) =>
                  setDraft({ ...draft, version: e.target.value })
                }
              />
              <span className="mt-1 block text-xs text-text-muted">
                {t("health.crash.version_help")}
              </span>
            </label>
            <label className="text-sm">
              {t("health.crash.since")}
              <input
                className={control}
                type="datetime-local"
                value={localTime(draft.since)}
                required
                onChange={(e) => {
                  if (e.target.value)
                    setDraft({
                      ...draft,
                      since: new Date(e.target.value).toISOString(),
                    });
                }}
              />
            </label>
            <label className="text-sm">
              {t("health.crash.until")}
              <input
                className={control}
                type="datetime-local"
                value={localTime(draft.until)}
                required
                onChange={(e) => {
                  if (e.target.value)
                    setDraft({
                      ...draft,
                      until: new Date(e.target.value).toISOString(),
                    });
                }}
              />
            </label>
            <label className="text-sm">
              {t("health.crash.type")}
              <select
                className={control}
                value={draft.type ?? ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    type: e.target.value as CrashFilters["type"],
                  })
                }
              >
                <option value="">{t("health.crash.all")}</option>
                {(["FATAL", "NON_FATAL", "ANR"] as const).map((type) => (
                  <option key={type} value={type}>
                    {t(`health.crash.types.${type}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              {t("health.crash.state")}
              <select
                className={control}
                value={draft.state ?? ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    state: e.target.value as CrashFilters["state"],
                  })
                }
              >
                <option value="">{t("health.crash.all")}</option>
                {(["OPEN", "CLOSED", "MUTED"] as const).map((state) => (
                  <option key={state} value={state}>
                    {t(`health.crash.states.${state}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-text-muted">
            {t("health.crash.date_help")}
          </p>
          <div className="flex flex-wrap gap-3">
            <AnatomyButton type="submit">
              {t("health.crash.apply")}
            </AnatomyButton>
            <AnatomyButton
              variant="secondary"
              type="button"
              isLoading={apps.isFetching || issues.isFetching}
              onClick={() => {
                void apps.refetch();
                if (hasApp) void issues.refetch();
              }}
            >
              {t("health.refresh")}
            </AnatomyButton>
          </div>
        </form>
        {apps.isError ? (
          <CrashError error={apps.error} />
        ) : apps.isPending ? (
          <p role="status">{t("health.loading")}</p>
        ) : !hasApp ? (
          <div className={card}>{t("health.crash.no_app")}</div>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              {
                apps.data?.find((app) => app.platform === filters.platform)
                  ?.displayName
              }{" "}
              · {filters.platform === "ios" ? "iOS" : "Android"} ·{" "}
              {t("health.crash.synced", {
                date: healthDate(
                  issues.dataUpdatedAt
                    ? new Date(issues.dataUpdatedAt).toISOString()
                    : null,
                  i18n.language,
                ),
              })}
            </p>
            {issues.isError ? (
              <CrashError error={issues.error} />
            ) : issues.isPending ? (
              <p role="status">{t("health.loading")}</p>
            ) : (
              <>
                {issues.data.items.length === 0 && (
                  <div className={card}>{t("health.crash.empty")}</div>
                )}
                <div className="grid gap-4 lg:grid-cols-2">
                  {issues.data.items.map((issue) => (
                    <Link
                      key={issue.id}
                      className={`${card} block space-y-2 hover:bg-surface-muted`}
                      to={`/admin/system-health/crashlytics/issues/${encodeURIComponent(issue.id)}?${crashSearch(filters)}`}
                    >
                      <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold">
                        <span>
                          {t(`health.crash.types.${issue.errorType}`, {
                            defaultValue: issue.errorType,
                          })}
                        </span>
                        <span>
                          {t(`health.crash.states.${issue.state}`, {
                            defaultValue: issue.state,
                          })}
                        </span>
                      </div>
                      <h2 className="break-words font-bold">{issue.title}</h2>
                      <p className="break-words text-sm text-text-muted">
                        {issue.subtitle}
                      </p>
                      <p className="text-sm">
                        {t("health.crash.events")}: {issue.eventsCount ?? "—"} ·{" "}
                        {t("health.crash.users")}:{" "}
                        {issue.impactedUsersCount ?? "—"}
                      </p>
                      <p className="text-xs text-text-muted">
                        {t("health.crash.last_seen")}:{" "}
                        {healthDate(issue.lastSeenTime, i18n.language)}
                      </p>
                    </Link>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <AnatomyButton
                    variant="secondary"
                    disabled={tokens.length === 0 || issues.isFetching}
                    onClick={() => {
                      const previous = [...tokens];
                      const token = previous.pop();
                      setTokens(previous);
                      setFilters({ ...filters, pageToken: token || undefined });
                    }}
                  >
                    {t("health.crash.previous")}
                  </AnatomyButton>
                  <span>{tokens.length + 1}</span>
                  <AnatomyButton
                    variant="secondary"
                    disabled={!issues.data.nextPageToken || issues.isFetching}
                    onClick={() => {
                      setTokens([...tokens, filters.pageToken ?? ""]);
                      setFilters({
                        ...filters,
                        pageToken: issues.data.nextPageToken!,
                      });
                    }}
                  >
                    {t("health.crash.next")}
                  </AnatomyButton>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </BasePageLayout>
  );
}
