import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import AnatomyTextField from "../../components/anatomy/AnatomyTextField";
import AnatomyTextFieldPassword from "../../components/anatomy/AnatomyTextFieldPassword";
import BrandLogo from "../../components/common/BrandLogo";
import LanguageSwitcher from "../../components/common/LanguageSwitcher";
import ThemeToggle from "../../components/common/ThemeToggle";
import { APP_NAME } from "../../config/brand";
import {
  passwordRecoveryService,
  PasswordRecoveryError,
} from "../../service/password-recovery.service";
import { isValidEmail } from "../../utils/validation.utils";

type Step = "email" | "code" | "password" | "done";
type FieldErrors = Partial<
  Record<"email" | "code" | "password" | "confirmation", string>
>;

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    const oldTitle = document.title;
    document.title = `${t("password_recovery.title")} | ${APP_NAME}`;
    return () => {
      document.title = oldTitle;
    };
  }, [t]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(
      () => setCooldown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const run = async (operation: (signal: AbortSignal) => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    setNotice("");
    // A stalled request must not leave the public recovery form disabled indefinitely.
    const timer = window.setTimeout(() => request.abort(), 30_000);
    try {
      await operation(request.signal);
    } catch (failure) {
      const status =
        failure instanceof PasswordRecoveryError ? failure.status : 0;
      setError(
        t(
          status === 429
            ? "password_recovery.rate_limited"
            : step === "email" && status === 400
              ? "forms.invalid_email"
              : [400, 401, 403, 404].includes(status)
                ? "password_recovery.invalid_code"
                : "password_recovery.connection_error",
        ),
      );
      if (step === "password" && [400, 401, 403, 404].includes(status)) {
        setPassword("");
        setConfirmation("");
        setCode("");
        setStep("code");
      }
    } finally {
      window.clearTimeout(timer);
      inFlight.current = false;
      setBusy(false);
    }
  };

  const requestCode = () => {
    if (inFlight.current || cooldown > 0) return;
    if (!isValidEmail(email)) {
      setFieldErrors({ email: t("forms.invalid_email") });
      return;
    }
    const normalized = email.trim().toLowerCase();
    void run(async (signal) => {
      await passwordRecoveryService.requestCode(normalized, signal, identifier);
      setEmail(normalized);
      setCode("");
      setPassword("");
      setConfirmation("");
      setFieldErrors({});
      setCooldown(60);
      setNotice(t("password_recovery.code_sent"));
      setStep("code");
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    if (step === "email") {
      requestCode();
      return;
    }
    if (!/^\d{4}$/.test(code)) {
      setFieldErrors({ code: t("password_recovery.code_error") });
      return;
    }
    if (step === "code") {
      void run(async (signal) => {
        await passwordRecoveryService.validateCode(
          email,
          code,
          signal,
          identifier,
        );
        setFieldErrors({});
        setStep("password");
      });
      return;
    }
    if (step !== "password") return;
    const errors: FieldErrors = {};
    if (password.length < 8 || password.length > 72)
      errors.password = t("password_recovery.password_help");
    if (!confirmation || confirmation !== password)
      errors.confirmation = t("password_recovery.password_mismatch");
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    void run(async (signal) => {
      // The server checks the code again and consumes it atomically with the password update.
      await passwordRecoveryService.resetPassword(
        email,
        code,
        password,
        signal,
        identifier,
      );
      setCode("");
      setPassword("");
      setConfirmation("");
      setEmail("");
      setIdentifier("");
      setStep("done");
    });
  };

  const changeEmail = () => {
    if (inFlight.current) return;
    setCode("");
    setPassword("");
    setConfirmation("");
    setFieldErrors({});
    setError("");
    setNotice("");
    setStep("email");
  };

  return (
    <main className="min-h-dvh bg-background px-4 py-10 text-text-main">
      <div className="mx-auto max-w-md space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/login">
            <BrandLogo className="h-12 w-32" />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
        <section
          className="space-y-5 rounded-3xl border border-border bg-background-card p-6 shadow-sm sm:p-8"
          aria-busy={busy}
        >
          <div className="flex items-center gap-3 text-primary">
            {step === "done" ? (
              <CheckCircle2 aria-hidden="true" className="h-7 w-7 shrink-0" />
            ) : (
              <KeyRound aria-hidden="true" className="h-7 w-7 shrink-0" />
            )}
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-2xl font-bold outline-none"
            >
              {t(
                step === "done"
                  ? "password_recovery.success_title"
                  : "password_recovery.title",
              )}
            </h1>
          </div>
          {step === "done" ? (
            <p role="status">{t("password_recovery.success")}</p>
          ) : (
            <>
              <p className="text-sm text-text-muted">
                {t(
                  step === "email"
                    ? "password_recovery.intro"
                    : step === "code"
                      ? "password_recovery.code_help"
                      : "password_recovery.new_password_help",
                )}
              </p>
              {step !== "email" && (
                <p className="break-all text-sm font-semibold">{email}</p>
              )}
              {notice && (
                <p
                  role="status"
                  className="rounded-control border border-border bg-surface-muted p-3 text-sm"
                >
                  {notice}
                </p>
              )}
              {error && (
                <p
                  role="alert"
                  className="rounded-control border border-danger/30 bg-danger-surface p-3 text-sm text-danger"
                >
                  {error}
                </p>
              )}
              <form onSubmit={submit} noValidate className="space-y-4">
                <fieldset disabled={busy} className="space-y-4">
                  {step === "email" && (
                    <AnatomyTextField
                      label={t("password_recovery.email")}
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      icon={<Mail />}
                      value={email}
                      maxLength={254}
                      required
                      error={fieldErrors.email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setFieldErrors({});
                        setError("");
                      }}
                    />
                  )}
                  {step === "email" && (
                    <AnatomyTextField
                      label={t("password_recovery.identifier")}
                      helperText={t("password_recovery.identifier_help")}
                      value={identifier}
                      autoComplete="username"
                      maxLength={50}
                      onChange={(event) => {
                        setIdentifier(event.target.value);
                        setError("");
                      }}
                    />
                  )}
                  {step === "code" && (
                    <AnatomyTextField
                      label={t("password_recovery.code")}
                      value={code}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{4}"
                      minLength={4}
                      maxLength={4}
                      required
                      error={fieldErrors.code}
                      onChange={(event) => {
                        setCode(
                          event.target.value.replace(/\D/g, "").slice(0, 4),
                        );
                        setFieldErrors({});
                        setError("");
                      }}
                    />
                  )}
                  {step === "password" && (
                    <>
                      <AnatomyTextFieldPassword
                        label={t("password_recovery.new_password")}
                        value={password}
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        error={fieldErrors.password}
                        helperText={t("password_recovery.password_help")}
                        onChange={(event) => {
                          setPassword(event.target.value);
                          setFieldErrors({});
                          setError("");
                        }}
                      />
                      <AnatomyTextFieldPassword
                        label={t("password_recovery.confirm_password")}
                        value={confirmation}
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        error={fieldErrors.confirmation}
                        onChange={(event) => {
                          setConfirmation(event.target.value);
                          setFieldErrors({});
                          setError("");
                        }}
                      />
                    </>
                  )}
                </fieldset>
                <AnatomyButton
                  type="submit"
                  fullWidth
                  isLoading={busy}
                  disabled={step === "email" && cooldown > 0}
                >
                  {t(
                    step === "email"
                      ? "password_recovery.send_code"
                      : step === "code"
                        ? "password_recovery.verify_code"
                        : "password_recovery.save_password",
                  )}
                </AnatomyButton>
              </form>
              {cooldown > 0 && (
                <p role="timer" className="text-xs text-text-muted">
                  {t("password_recovery.resend_wait", { seconds: cooldown })}
                </p>
              )}
              {step === "code" && (
                <AnatomyButton
                  type="button"
                  variant="ghost"
                  fullWidth
                  disabled={busy || cooldown > 0}
                  onClick={requestCode}
                >
                  {t("password_recovery.resend")}
                </AnatomyButton>
              )}
              {step !== "email" && (
                <AnatomyButton
                  type="button"
                  variant="ghost"
                  fullWidth
                  disabled={busy}
                  onClick={changeEmail}
                >
                  {t("password_recovery.change_email")}
                </AnatomyButton>
              )}
            </>
          )}
          <Link
            to="/login"
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            {t("password_recovery.back_to_login")}
          </Link>
        </section>
      </div>
    </main>
  );
}
