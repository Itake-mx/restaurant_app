import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldCheck, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import AnatomyTextField from "../../components/anatomy/AnatomyTextField";
import AnatomyTextFieldPassword from "../../components/anatomy/AnatomyTextFieldPassword";
import ConfirmModal from "../../components/common/ConfirmModal";
import { APP_NAME, BRAND_ASSETS } from "../../config/brand";
import {
  accountDeletionService,
  AccountDeletionError,
  type DeletionProof,
} from "../../service/account-deletion.service";

export default function DeleteAccountPage() {
  const { t } = useTranslation();
  const [step, setStep] = useState<"identity" | "code" | "confirm" | "done">(
    "identity",
  );
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [proof, setProof] = useState<DeletionProof | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const oldTitle = document.title;
    document.title = `${t("delete_account.title")} | ${APP_NAME}`;
    return () => {
      document.title = oldTitle;
      controller.current?.abort();
    };
  }, [t]);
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
  useEffect(() => {
    if (!proof) return;
    const timer = window.setTimeout(
      () => {
        setProof(null);
        setAcknowledged(false);
        setConfirmationOpen(false);
        setPassword("");
        setCode("");
        setStep("identity");
        setError(t("delete_account.expired"));
      },
      Math.min(proof.expiresIn, 300) * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [proof, t]);
  const beginRequest = () => {
    controller.current?.abort();
    controller.current = new AbortController();
    setBusy(true);
    setError("");
    return controller.current.signal;
  };
  const report = (failure: unknown) => {
    if (failure instanceof DOMException && failure.name === "AbortError")
      return;
    setError(
      t(
        failure instanceof AccountDeletionError && failure.status === 429
          ? "delete_account.rate_limited"
          : failure instanceof AccountDeletionError && failure.status === 409
            ? "delete_account.active_orders"
            : failure instanceof AccountDeletionError &&
                [400, 401, 403].includes(failure.status)
              ? "delete_account.verification_failed"
              : "delete_account.connection_error",
      ),
    );
  };
  const requestCode = async () => {
    if (busy || cooldown > 0) return;
    if (!/^\d{10}$/.test(phone) || !password) {
      setError(t("delete_account.identity_error"));
      return;
    }
    const signal = beginRequest();
    try {
      await accountDeletionService.requestCode(`+52${phone}`, signal);
      setStep("code");
      setCode("");
      setCooldown(60);
    } catch (failure) {
      report(failure);
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    if (busy) return;
    if (!/^\d{4}$/.test(code)) {
      setError(t("delete_account.code_error"));
      return;
    }
    const signal = beginRequest();
    try {
      const verified = await accountDeletionService.verify(
        `+52${phone}`,
        password,
        code,
        signal,
      );
      if (
        !verified.token ||
        !Number.isFinite(verified.expiresIn) ||
        verified.expiresIn <= 0
      )
        throw new Error("Invalid proof");
      setProof(verified);
      setPassword("");
      setCode("");
      setAcknowledged(false);
      setStep("confirm");
    } catch (failure) {
      report(failure);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (busy || !proof || !acknowledged || !confirmationOpen) return;
    const signal = beginRequest();
    try {
      const result = await accountDeletionService.confirm(proof.token, signal);
      if (result.success !== true)
        throw new Error("Deletion was not confirmed");
      setProof(null);
      setPassword("");
      setCode("");
      setPhone("");
      setConfirmationOpen(false);
      setStep("done");
    } catch (failure) {
      report(failure);
      setConfirmationOpen(false);
    } finally {
      setBusy(false);
    }
  };
  const reset = () => {
    if (!busy) {
      setProof(null);
      setPassword("");
      setCode("");
      setError("");
      setAcknowledged(false);
      setConfirmationOpen(false);
      setStep("identity");
    }
  };
  return (
    <main className="min-h-dvh bg-background px-4 py-10 text-text-main">
      <div className="mx-auto max-w-xl space-y-6">
        <a href="https://itake.mx" className="inline-block">
          <img src={BRAND_ASSETS.logo} alt={APP_NAME} className="h-12 w-auto" />
        </a>
        <section
          className="space-y-5 rounded-3xl border border-border bg-background-card p-6 shadow-sm sm:p-8"
          aria-busy={busy}
        >
          <div className="flex items-center gap-3 text-primary">
            {step === "done" ? (
              <CheckCircle2 aria-hidden="true" className="h-7 w-7" />
            ) : (
              <ShieldCheck aria-hidden="true" className="h-7 w-7" />
            )}
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-2xl font-bold outline-none"
            >
              {t(
                step === "done"
                  ? "delete_account.done_title"
                  : "delete_account.title",
              )}
            </h1>
          </div>
          {step === "done" ? (
            <div role="status" className="space-y-4">
              <p>{t("delete_account.done")}</p>
              <p className="text-sm text-text-muted">
                {t("delete_account.retention")}
              </p>
              <a
                href="https://itake.mx"
                className="inline-flex min-h-11 items-center font-semibold text-primary underline"
              >
                {t("delete_account.return_home")}
              </a>
            </div>
          ) : (
            <>
              <p className="text-sm text-text-muted">
                {t("delete_account.intro", { appName: APP_NAME })}
              </p>
              <div className="rounded-2xl border border-border bg-surface-muted p-4 text-sm">
                <p className="font-semibold">
                  {t("delete_account.removed_title")}
                </p>
                <p className="mt-1">{t("delete_account.removed")}</p>
                <p className="mt-3 text-text-muted">
                  {t("delete_account.retention")}
                </p>
              </div>
              {error && (
                <p
                  role="alert"
                  className="rounded-control border border-danger/30 bg-danger-surface p-3 text-sm text-danger"
                >
                  {error}
                </p>
              )}
              {step === "identity" && (
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void requestCode();
                  }}
                >
                  <fieldset disabled={busy} className="space-y-4">
                    <AnatomyTextField
                      label={t("delete_account.phone")}
                      prefix="+52"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={phone}
                      maxLength={10}
                      onChange={(event) =>
                        setPhone(
                          event.target.value.replace(/\D/g, "").slice(0, 10),
                        )
                      }
                      placeholder="5512345678"
                      required
                    />
                    <AnatomyTextFieldPassword
                      label={t("forms.password")}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                      maxLength={256}
                      required
                    />
                  </fieldset>
                  <p className="text-xs text-text-muted">
                    {t("delete_account.code_help")}
                  </p>
                  <AnatomyButton
                    type="submit"
                    fullWidth
                    isLoading={busy}
                    disabled={cooldown > 0}
                  >
                    {cooldown > 0
                      ? t("delete_account.resend_wait", { seconds: cooldown })
                      : t("delete_account.send_code")}
                  </AnatomyButton>
                </form>
              )}
              {step === "code" && (
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void verify();
                  }}
                >
                  <p>
                    {t("delete_account.code_sent", {
                      phone: `***${phone.slice(-4)}`,
                    })}
                  </p>
                  <AnatomyTextField
                    label={t("delete_account.code")}
                    value={code}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{4}"
                    minLength={4}
                    maxLength={4}
                    required
                    disabled={busy}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                  />
                  <AnatomyButton type="submit" fullWidth isLoading={busy}>
                    {t("delete_account.verify")}
                  </AnatomyButton>
                  <div className="flex flex-wrap gap-2">
                    <AnatomyButton
                      type="button"
                      variant="ghost"
                      disabled={busy || cooldown > 0}
                      onClick={() => void requestCode()}
                    >
                      {cooldown > 0
                        ? t("delete_account.resend_wait", { seconds: cooldown })
                        : t("delete_account.resend")}
                    </AnatomyButton>
                    <AnatomyButton
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={reset}
                    >
                      {t("delete_account.change_details")}
                    </AnatomyButton>
                  </div>
                </form>
              )}
              {step === "confirm" && proof && (
                <div className="space-y-4">
                  <p className="font-semibold">
                    {t("delete_account.verified", { phone: proof.phone })}
                  </p>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0 accent-primary"
                      checked={acknowledged}
                      disabled={busy}
                      onChange={(event) =>
                        setAcknowledged(event.target.checked)
                      }
                    />
                    <span>{t("delete_account.acknowledge")}</span>
                  </label>
                  <AnatomyButton
                    fullWidth
                    variant="danger"
                    disabled={!acknowledged || busy}
                    onClick={() => setConfirmationOpen(true)}
                  >
                    <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />
                    {t("delete_account.delete")}
                  </AnatomyButton>
                  <AnatomyButton
                    fullWidth
                    variant="ghost"
                    disabled={busy}
                    onClick={reset}
                  >
                    {t("common.cancel")}
                  </AnatomyButton>
                </div>
              )}
            </>
          )}
        </section>
        <a
          href="/aviso-de-privacidad"
          className="inline-flex min-h-11 items-center text-sm text-text-muted underline"
        >
          {t("delete_account.privacy")}
        </a>
      </div>
      <ConfirmModal
        isOpen={confirmationOpen}
        onClose={() => {
          if (!busy) setConfirmationOpen(false);
        }}
        onConfirm={() => void remove()}
        title={t("delete_account.final_title")}
        message={t("delete_account.final_message")}
        confirmText={t("delete_account.delete")}
        variant="danger"
        isLoading={busy}
      />
    </main>
  );
}
