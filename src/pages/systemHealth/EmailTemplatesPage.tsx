import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Mail, Send } from "lucide-react";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import BasePageLayout from "../../components/layout/BaseLayout";
import { useErrorHandler } from "../../hooks/use.error.handler";
import {
  emailTemplatesService,
  type EmailPreviewResult,
  type EmailTemplateDefinition,
} from "../../service/email-templates.service";
import { card, control, useSystemHealthAccess } from "./health.shared";

function TemplateForm({ definition }: { definition: EmailTemplateDefinition }) {
  const { t } = useTranslation();
  const allowed = useSystemHealthAccess();
  const { handleError } = useErrorHandler();
  const [email, setEmail] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [result, setResult] = useState<EmailPreviewResult | null>(null);
  const send = useMutation({
    mutationFn: emailTemplatesService.send,
    retry: false,
    onSuccess: setResult,
    onError: handleError,
  });
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!allowed || send.isPending || result) return;
    const values = Object.fromEntries(
      definition.fields.map((field) => [
        field.name,
        field.type === "datetime" && fields[field.name]
          ? new Date(fields[field.name]).toISOString()
          : (fields[field.name] ?? "").trim(),
      ]),
    );
    try {
      await send.mutateAsync({
        email: email.trim(),
        template: definition.id,
        fields: values,
      });
    } catch {
      /* Preserve the form on transport failure; the error handler reports it. */
    }
  }
  return (
    <form
      className={`${card} space-y-5`}
      onSubmit={(event) => void submit(event)}
    >
      <div>
        <h2 className="text-xl font-bold">
          {t(`health.email.templates.${definition.id}`)}
        </h2>
        <p className="mt-2 text-sm text-text-muted">
          {t(`health.email.descriptions.${definition.id}`)}
        </p>
      </div>
      <label className="block text-sm font-medium">
        {t("health.email.recipient")}
        <input
          className={control}
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={send.isPending || !!result}
          placeholder="qa@example.com"
        />
      </label>
      <fieldset
        disabled={send.isPending || !!result}
        className="grid min-w-0 gap-4 md:grid-cols-2"
      >
        <legend className="mb-4 text-sm font-semibold">
          {t("health.email.template_data")}
        </legend>
        {definition.fields.map((field) => {
          const value = fields[field.name] ?? "";
          const common = {
            id: `template-${definition.id}-${field.name}`,
            className: control,
            required: field.required,
            value,
            onChange: (
              event: React.ChangeEvent<
                HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
              >,
            ) =>
              setFields((previous) => ({
                ...previous,
                [field.name]: event.target.value,
              })),
          };
          return (
            <div
              key={field.name}
              className={field.type === "textarea" ? "md:col-span-2" : ""}
            >
              <label htmlFor={common.id} className="block text-sm">
                {t(`health.email.fields.${field.name}`)}{" "}
                {!field.required && (
                  <span className="text-text-muted">
                    ({t("health.email.optional")})
                  </span>
                )}
              </label>
              {field.type === "select" ? (
                <select {...common}>
                  <option value="">{t("health.email.select_value")}</option>
                  {field.options?.map((option) => (
                    <option value={option} key={option}>
                      {t(`health.${option}`, { defaultValue: option })}
                    </option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  {...common}
                  maxLength={field.maxLength}
                  rows={5}
                  className={`${control} p-3`}
                />
              ) : (
                <input
                  {...common}
                  type={
                    field.type === "datetime" ? "datetime-local" : field.type
                  }
                  maxLength={
                    field.type === "number" ? undefined : field.maxLength
                  }
                  pattern={field.pattern}
                  min={field.min}
                  max={field.max}
                  step={field.type === "number" ? "0.01" : undefined}
                  inputMode={
                    field.name === "code" || field.name === "accountNumber"
                      ? "numeric"
                      : undefined
                  }
                  autoComplete="off"
                />
              )}
              {field.name === "code" && (
                <p className="mt-1 text-xs text-text-muted">
                  {t("health.email.code_help")}
                </p>
              )}
              {field.name === "createdAt" && (
                <p className="mt-1 text-xs text-text-muted">
                  {t("health.email.date_help")}
                </p>
              )}
            </div>
          );
        })}
      </fieldset>
      <p className="rounded-control bg-surface-muted p-3 text-sm text-text-muted">
        {t("health.email.test_notice")}
      </p>
      <AnatomyButton
        type="submit"
        isLoading={send.isPending}
        disabled={!allowed || !!result}
      >
        <Send className="mr-2 h-4 w-4" />
        {t("health.email.send")}
      </AnatomyButton>
      {send.isError && (
        <p role="alert" className="text-sm">
          {t("health.email.transport_error")}
        </p>
      )}
      {result && (
        <div
          role={result.status === "failed" ? "alert" : "status"}
          className={`space-y-3 rounded-control border p-4 ${result.status === "failed" ? "border-danger/30 bg-danger-surface text-danger" : "border-border bg-surface-muted"}`}
        >
          <p className="font-semibold">
            {t(
              result.status === "accepted"
                ? "health.email.accepted"
                : "health.email.failed",
            )}
          </p>
          <p className="text-sm">
            {result.status === "accepted"
              ? t("health.email.delivery_notice")
              : t(
                  `health.email.errors.${result.failure?.code ?? "EMAIL_SEND_FAILED"}`,
                  { defaultValue: t("health.email.errors.EMAIL_SEND_FAILED") },
                )}
          </p>
          {result.status === "failed" && result.failure && (
            <div className="space-y-1 break-all font-mono text-xs">
              <p>
                {result.failure.code}
                {result.failure.smtpCode ? ` · ${result.failure.smtpCode}` : ""}
                {result.failure.smtpResponseCode
                  ? ` · SMTP ${result.failure.smtpResponseCode}`
                  : ""}
              </p>
              {result.failure.requestId && (
                <p>
                  {t("health.email.request_id")}: {result.failure.requestId}
                </p>
              )}
            </div>
          )}
          <AnatomyButton
            type="button"
            variant="secondary"
            onClick={() => {
              setResult(null);
              send.reset();
            }}
          >
            {t("health.email.another")}
          </AnatomyButton>
        </div>
      )}
    </form>
  );
}

export default function EmailTemplatesPage() {
  const { t } = useTranslation();
  const allowed = useSystemHealthAccess();
  const [template, setTemplate] = useState("");
  const catalog = useQuery({
    queryKey: ["system-health", "email-templates"],
    queryFn: ({ signal }) => emailTemplatesService.catalog(signal),
    enabled: allowed,
  });
  const definition = catalog.data?.templates.find(
    (item) => item.id === template,
  );
  return (
    <BasePageLayout
      title={t("health.email.title")}
      subtitle={t("health.email.description")}
      isLoading={catalog.isLoading}
    >
      <div className="space-y-5">
        {catalog.isError ? (
          <div role="alert" className={card}>
            <p>{t("health.load_error")}</p>
            <AnatomyButton
              variant="secondary"
              onClick={() => void catalog.refetch()}
            >
              {t("health.refresh")}
            </AnatomyButton>
          </div>
        ) : (
          <>
            <section className={card}>
              <label className="block text-sm font-semibold">
                {t("health.email.choose_template")}
                <select
                  className={control}
                  value={template}
                  onChange={(event) => setTemplate(event.target.value)}
                >
                  <option value="">{t("health.email.select_template")}</option>
                  {catalog.data?.templates.map((item) => (
                    <option key={item.id} value={item.id}>
                      {t(`health.email.templates.${item.id}`, {
                        defaultValue: item.id,
                      })}
                    </option>
                  ))}
                </select>
              </label>
            </section>
            {definition ? (
              <TemplateForm key={definition.id} definition={definition} />
            ) : (
              <div className={`${card} text-text-muted`}>
                <Mail className="mb-3 h-7 w-7" />
                {t("health.email.select_help")}
              </div>
            )}
          </>
        )}
      </div>
    </BasePageLayout>
  );
}
