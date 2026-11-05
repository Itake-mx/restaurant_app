import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, RefreshCw } from "lucide-react";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { useSupport } from "../../hooks/support/use.support";
import type {
  SupportRequestDetail,
  SupportStatus,
} from "../../service/support.service";
import SupportStatusBadge from "./SupportStatusBadge";
import { supportDate, supportStatuses } from "./support.utils";

function ManagementForm({
  request,
  save,
  pending,
}: {
  request: SupportRequestDetail;
  save: (
    status: SupportStatus,
    comment: string,
    expectedVersion: number,
  ) => Promise<SupportRequestDetail>;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState(request.status);
  const [comment, setComment] = useState("");
  const [expectedVersion, setExpectedVersion] = useState(
    request.managementVersion,
  );
  const changed = expectedVersion !== request.managementVersion;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!comment.trim() || pending || changed) return;
    try {
      const saved = await save(status, comment.trim(), expectedVersion);
      setExpectedVersion(saved.managementVersion);
      setStatus(saved.status);
      setComment("");
    } catch {
      /* Mutation reports errors; retain the draft. */
    }
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="rounded-card border border-border bg-background-card p-5 space-y-4"
    >
      <h2 className="text-lg font-bold">{t("support.manage")}</h2>
      <p className="text-sm text-text-muted">{t("support.internal_notice")}</p>
      {changed && (
        <div
          role="alert"
          className="space-y-2 rounded-control bg-primary/10 p-3 text-sm"
        >
          <p>{t("support.changed")}</p>
          <AnatomyButton
            type="button"
            variant="secondary"
            fullWidth
            className="whitespace-normal!"
            onClick={() => {
              setExpectedVersion(request.managementVersion);
              setStatus(request.status);
            }}
          >
            {t("support.use_current")}
          </AnatomyButton>
        </div>
      )}
      <label className="block text-sm font-medium">
        {t("support.status_label")}
        <select
          disabled={pending}
          value={status}
          onChange={(event) => setStatus(event.target.value as SupportStatus)}
          className="mt-1 min-h-11 w-full rounded-control border border-border bg-background-card px-3"
        >
          {supportStatuses.map((value) => (
            <option key={value} value={value}>
              {t(`support.status.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        {t("support.comment")}
        <textarea
          required
          maxLength={2000}
          rows={5}
          value={comment}
          disabled={pending}
          onChange={(event) => setComment(event.target.value)}
          className="mt-1 w-full resize-y rounded-control border border-border bg-background-card p-3"
          placeholder={t("support.comment_placeholder")}
        />
      </label>
      <p className="text-right text-xs text-text-muted">
        {comment.length}/2000
      </p>
      <AnatomyButton
        type="submit"
        fullWidth
        isLoading={pending}
        disabled={!comment.trim() || changed}
      >
        {t("support.save")}
      </AnatomyButton>
    </form>
  );
}

export default function SupportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { detail, update } = useSupport({ page: 1, limit: 20 }, id);
  const request = detail.data;
  return (
    <BasePageLayout
      title={request?.referenceCode ?? t("support.title")}
      subtitle={t("support.detail_subtitle")}
      headerActions={
        <div className="flex gap-2">
          <AnatomyButton
            variant="secondary"
            onClick={() => navigate("/admin/help-feedback")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("support.back")}
          </AnatomyButton>
          <AnatomyButton
            variant="secondary"
            isLoading={detail.isFetching}
            disabled={update.isPending}
            onClick={() => void detail.refetch()}
            aria-label={t("support.refresh")}
          >
            <RefreshCw className="h-4 w-4" />
          </AnatomyButton>
        </div>
      }
      isLoading={detail.isLoading}
    >
      {detail.isError ? (
        <div
          role="alert"
          className="rounded-card border border-danger/30 p-6 text-danger"
        >
          {t("support.load_error")}{" "}
          <AnatomyButton
            variant="secondary"
            onClick={() => void detail.refetch()}
          >
            {t("support.retry")}
          </AnatomyButton>
        </div>
      ) : (
        request && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
            <div className="min-w-0 space-y-6">
              <section className="rounded-card border border-border bg-background-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-bold text-primary">
                    {t(`support.source.${request.source}`)}
                  </span>
                  <SupportStatusBadge status={request.status} />
                </div>
                <h2 className="break-words text-xl font-bold">
                  {request.contactName}
                </h2>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  {[
                    [t("support.email"), request.contactEmail],
                    [t("support.phone"), request.contactPhone],
                    [
                      t("support.created"),
                      supportDate(request.createdAt, i18n.language),
                    ],
                    [
                      t("support.resolved"),
                      supportDate(request.resolvedAt, i18n.language),
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-text-muted">{label}</dt>
                      <dd className="break-all font-medium">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-border pt-4">
                  <h3 className="mb-2 font-bold">{t("support.message")}</h3>
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {request.message}
                  </p>
                </div>
                <details className="border-t border-border pt-3 text-sm">
                  <summary className="cursor-pointer font-bold">
                    {t("support.technical")}
                  </summary>
                  <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                    {[
                      [
                        t("support.platform"),
                        [request.platform, request.osVersion]
                          .filter(Boolean)
                          .join(" "),
                      ],
                      [
                        t("support.app_version"),
                        [request.appVersion, request.buildNumber]
                          .filter(Boolean)
                          .join(" / "),
                      ],
                      [t("support.device"), request.deviceModel],
                      [
                        t("support.email_delivery"),
                        t(`support.email_status.${request.emailStatus}`),
                      ],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-text-muted">{label}</dt>
                        <dd className="break-words">{value || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </section>
              <section className="rounded-card border border-border bg-background-card p-5">
                <h2 className="mb-4 text-lg font-bold">
                  {t("support.history")}
                </h2>
                {request.history.length === 0 ? (
                  <p className="text-sm text-text-muted">
                    {t("support.no_history")}
                  </p>
                ) : (
                  <ol className="space-y-4">
                    {request.history.map((event) => (
                      <li
                        key={event.id}
                        className="border-l-2 border-primary/30 pl-4"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <SupportStatusBadge status={event.fromStatus} />
                          <span aria-hidden="true">→</span>
                          <SupportStatusBadge status={event.toStatus} />
                        </div>
                        <p className="mt-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm">
                          {event.comment}
                        </p>
                        <p className="mt-2 text-xs text-text-muted">
                          {event.actorName} ·{" "}
                          {supportDate(event.createdAt, i18n.language)} · CDMX
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
            <aside className="min-w-0">
              <ManagementForm
                key={request.id}
                request={request}
                pending={update.isPending}
                save={(status, comment, expectedVersion) =>
                  update.mutateAsync({ status, comment, expectedVersion })
                }
              />
            </aside>
          </div>
        )
      )}
    </BasePageLayout>
  );
}
