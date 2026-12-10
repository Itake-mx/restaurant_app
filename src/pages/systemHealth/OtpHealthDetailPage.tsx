import { HealthState } from "./HealthComponents";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { useErrorHandler } from "../../hooks/use.error.handler";
import { AppError } from "../../data/models/api/api.types";
import {
  systemHealthService,
  type OtpDetail,
  type ReviewStatus,
} from "../../service/system-health.service";
import {
  card,
  control,
  healthDate,
  reviewStatuses,
  useSystemHealthAccess,
} from "./health.shared";

function ReviewForm({
  record,
  save,
  pending,
}: {
  record: OtpDetail;
  save: (
    status: ReviewStatus,
    comment: string,
    version: number,
  ) => Promise<OtpDetail>;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState(record.reviewStatus);
  const [comment, setComment] = useState("");
  const [version, setVersion] = useState(record.managementVersion);
  const changed = version !== record.managementVersion;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || changed) return;
    try {
      const updated = await save(status, comment, version);
      setVersion(updated.managementVersion);
      setStatus(updated.reviewStatus);
      setComment("");
    } catch {
      /* The mutation retains the draft and reports the error. */
    }
  }
  return (
    <form
      className={`${card} space-y-4`}
      onSubmit={(event) => void submit(event)}
    >
      <h2 className="text-lg font-bold">{t("health.manage")}</h2>
      <p className="text-sm text-text-muted">{t("health.review_notice")}</p>
      {changed && (
        <div
          role="alert"
          className="space-y-2 rounded-control bg-primary/10 p-3"
        >
          <p>{t("health.conflict")}</p>
          <AnatomyButton
            type="button"
            variant="secondary"
            onClick={() => {
              setVersion(record.managementVersion);
              setStatus(record.reviewStatus);
            }}
          >
            {t("health.load_current")}
          </AnatomyButton>
        </div>
      )}
      <label className="block text-sm">
        {t("health.review_status")}
        <select
          className={control}
          value={status}
          disabled={pending}
          onChange={(event) => setStatus(event.target.value as ReviewStatus)}
        >
          {reviewStatuses.map((value) => (
            <option key={value} value={value}>
              {t(`health.review.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        {t("health.comment")}
        <textarea
          className={`${control} p-3`}
          rows={5}
          maxLength={2000}
          value={comment}
          disabled={pending}
          onChange={(event) => setComment(event.target.value)}
          placeholder={t("health.comment_placeholder")}
        />
      </label>
      <AnatomyButton
        type="submit"
        fullWidth
        isLoading={pending}
        disabled={
          changed || (status === record.reviewStatus && !comment.trim())
        }
      >
        {t("health.save")}
      </AnatomyButton>
    </form>
  );
}
export default function OtpHealthDetailPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const allowed = useSystemHealthAccess();
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const query = useQuery({
    queryKey: ["system-health", "otp-detail", id],
    queryFn: ({ signal }) => systemHealthService.otpDetail(id!, signal),
    enabled: allowed && !!id,
    refetchInterval: 30_000,
  });
  const update = useMutation({
    mutationFn: ({
      status,
      comment,
      version,
    }: {
      status: ReviewStatus;
      comment: string;
      version: number;
    }) => {
      if (!allowed || !id) throw new Error("System admin required");
      return systemHealthService.review(id, {
        status,
        comment: comment.trim() || undefined,
        expectedVersion: version,
      });
    },
    onSuccess: (record) => {
      client.setQueryData(["system-health", "otp-detail", id], record);
      void client.invalidateQueries({ queryKey: ["system-health", "otp"] });
      void client.invalidateQueries({ queryKey: ["system-health", "summary"] });
    },
    onError: (error) => {
      if (error instanceof AppError && error.statusCode === 409)
        void query.refetch();
      handleError(error);
    },
  });
  const record = query.data;
  return (
    <BasePageLayout
      title={t("health.otp_detail")}
      subtitle={record?.phone}
      isLoading={query.isLoading}
      headerActions={
        <Link
          className="font-semibold text-primary underline"
          to="/admin/system-health/otp"
        >
          {t("health.back")}
        </Link>
      }
    >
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
      ) : (
        record && (
          <div className="grid items-start gap-6 xl:grid-cols-[2fr_1fr]">
            <div className="min-w-0 space-y-5">
              <section className={`${card} space-y-3`}>
                <h2 className="text-xl font-bold">
                  {record.phone} · {t(`health.${record.profile}`)}
                </h2>
                <p className="text-sm">
                  {t("health.created")}:{" "}
                  {healthDate(record.createdAt, i18n.language)}
                </p>
                <p className="text-sm">
                  {t("health.verified")}:{" "}
                  {healthDate(record.verifiedAt, i18n.language)}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span>{t("health.automatic_fallback")}:</span>
                  <HealthState value={record.fallbackState} />
                </div>
                <p className="break-all font-mono text-xs text-text-muted">
                  {record.id}
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="text-lg font-bold">{t("health.attempts")}</h2>
                {record.attempts.map((attempt) => (
                  <article key={attempt.id} className={`${card} space-y-3`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold">
                        {attempt.channel.toUpperCase()} ·{" "}
                        {t(
                          attempt.automatic
                            ? "health.automatic"
                            : "health.manual",
                        )}
                      </h3>
                      <time className="text-sm text-text-muted">
                        {healthDate(attempt.createdAt, i18n.language)}
                      </time>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <HealthState value={attempt.sendStatus} />
                      <HealthState value={attempt.deliveryStatus} />
                    </div>
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      {[
                        [t("health.reference"), attempt.reference],
                        [t("health.provider_request"), attempt.requestId],
                        [t("health.provider_code"), attempt.providerStatus],
                        [t("health.error_code"), attempt.errorCode],
                        [t("health.provider_state"), attempt.providerState],
                        [t("health.action"), attempt.action],
                        [
                          t("health.attempts_remaining"),
                          attempt.attemptsRemaining,
                        ],
                        [t("health.cooldown"), attempt.resendAvailableIn],
                        [
                          t("health.expires"),
                          healthDate(attempt.expiresAt, i18n.language),
                        ],
                        [
                          t("health.delivery_date"),
                          healthDate(attempt.deliveryOccurredAt, i18n.language),
                        ],
                      ].map(([label, value]) => (
                        <div key={String(label)}>
                          <dt className="text-text-muted">{label}</dt>
                          <dd className="break-all font-mono">
                            {value ?? "—"}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                ))}
              </section>
              <section className={`${card} space-y-4`}>
                <h2 className="text-lg font-bold">{t("health.history")}</h2>
                {record.history.length === 0 && (
                  <p className="text-sm text-text-muted">
                    {t("health.no_history")}
                  </p>
                )}
                {record.history.map((event) => (
                  <article
                    key={event.id}
                    className="border-b border-border pb-3 last:border-0"
                  >
                    <p className="font-semibold">{event.actorName}</p>
                    <p className="text-sm text-text-muted">
                      {healthDate(event.createdAt, i18n.language)} ·{" "}
                      {t(`health.review.${event.fromStatus}`)} →{" "}
                      {t(`health.review.${event.toStatus}`)}
                    </p>
                    {event.comment && (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                        {event.comment}
                      </p>
                    )}
                  </article>
                ))}
              </section>
            </div>
            <ReviewForm
              key={record.id}
              record={record}
              pending={update.isPending}
              save={(status, comment, version) =>
                update.mutateAsync({ status, comment, version })
              }
            />
          </div>
        )
      )}
    </BasePageLayout>
  );
}
