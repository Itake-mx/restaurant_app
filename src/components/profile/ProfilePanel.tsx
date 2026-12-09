import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, User as UserIcon, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import AnatomyButton from "../anatomy/AnatomyButton";
import AnatomyTextField from "../anatomy/AnatomyTextField";
import AnatomyTextFieldPassword from "../anatomy/AnatomyTextFieldPassword";
import { useDialogAccessibility } from "../../hooks/use.dialog.accessibility";
import { useErrorHandler } from "../../hooks/use.error.handler";
import { useAuthStore } from "../../store/auth.store";
import { useToastStore } from "../../store/toast.store";
import { ownProfileService } from "../../service/own-profile.service";
import type { User } from "../../data/models/user/user";
import { isStrongPassword } from "../../utils/validation.utils";
import { queryKeys } from "../../config/query.keys";
import { getUserDisplayName } from "../../data/models/user/utils/user.utils";

function ProfileForm({
  profile,
  onBusyChange,
}: {
  profile: User;
  onBusyChange: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const addToast = useToastStore((state) => state.addToast);
  const [firstName, setFirstName] = useState(profile.firstName ?? "");
  const [lastName, setLastName] = useState(profile.lastName ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const inFlight = useRef(false);
  const changingPassword = !!(currentPassword || newPassword || confirmation);
  const changed =
    changingPassword ||
    firstName.trim() !== (profile.firstName ?? "") ||
    lastName.trim() !== (profile.lastName ?? "");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      inFlight.current ||
      !changed ||
      useAuthStore.getState().user?.id !== profile.id
    )
      return;
    const validation: Record<string, string> = {};
    if (!firstName.trim() || firstName.trim().length > 100)
      validation.firstName = t("profile.name_error");
    if (lastName.trim().length > 100)
      validation.lastName = t("profile.name_error");
    if (changingPassword) {
      if (!currentPassword) validation.currentPassword = t("forms.required");
      if (!isStrongPassword(newPassword) || newPassword.length > 72)
        validation.newPassword = t("profile.password_help");
      if (!confirmation || newPassword !== confirmation)
        validation.confirmation = t("password_recovery.password_mismatch");
    }
    setErrors(validation);
    if (Object.keys(validation).length) return;
    inFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      const result = await ownProfileService.update({
        ...(firstName.trim() !== (profile.firstName ?? "")
          ? { firstName: firstName.trim() }
          : {}),
        ...(lastName.trim() !== (profile.lastName ?? "")
          ? { lastName: lastName.trim() }
          : {}),
        ...(changingPassword ? { currentPassword, newPassword } : {}),
      });
      if (useAuthStore.getState().user?.id !== profile.id) return;
      if (result.user.id !== profile.id)
        throw new Error(t("profile.load_error"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      if (result.passwordChanged) {
        useAuthStore.getState().logout();
        addToast(t("profile.password_saved"), "success", 6000);
        navigate("/login", { replace: true });
      } else {
        useAuthStore.setState({ user: result.user });
        client.setQueryData(["own-profile", profile.id], result.user);
        void client.invalidateQueries({ queryKey: queryKeys.users.all });
        addToast(t("profile.saved"), "success");
      }
    } catch (error) {
      if (useAuthStore.getState().user?.id === profile.id) handleError(error);
    } finally {
      inFlight.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  };

  const details = [
    [t("profile.id"), profile.id],
    [t("profile.username"), profile.username],
    [t("profile.email"), profile.email],
    [t("profile.phone"), profile.phone],
    [t("profile.role"), profile.role?.name?.replaceAll("_", " ")],
    [t("profile.status"), profile.status],
    [t("profile.restaurant"), profile.restaurant?.name],
  ];
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-muted">
          {profile.profileImageUrl ? (
            <img
              src={profile.profileImageUrl}
              alt={getUserDisplayName(profile)}
              className="h-full w-full object-cover"
            />
          ) : (
            <UserIcon className="h-6 w-6 text-text-muted" aria-hidden="true" />
          )}
        </div>
        <p className="break-words font-semibold">
          {getUserDisplayName(profile)}
        </p>
      </div>
      <p className="text-sm text-text-muted">{t("profile.editable_help")}</p>
      <fieldset disabled={busy} className="space-y-4">
        <AnatomyTextField
          label={t("users.first_name")}
          value={firstName}
          required
          maxLength={100}
          autoComplete="given-name"
          error={errors.firstName}
          onChange={(event) => {
            setFirstName(event.target.value);
            setErrors({});
          }}
        />
        <AnatomyTextField
          label={t("users.last_name")}
          value={lastName}
          maxLength={100}
          autoComplete="family-name"
          error={errors.lastName}
          onChange={(event) => {
            setLastName(event.target.value);
            setErrors({});
          }}
        />
        <section className="space-y-4 rounded-2xl border border-border p-4">
          <h3 className="flex items-center gap-2 font-semibold text-text-main">
            <Lock className="h-4 w-4" aria-hidden="true" />
            {t("forms.change_password")}
          </h3>
          <p className="text-xs text-text-muted">
            {t("profile.password_optional")}
          </p>
          <AnatomyTextFieldPassword
            label={t("profile.current_password")}
            value={currentPassword}
            maxLength={256}
            autoComplete="current-password"
            error={errors.currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
              setErrors({});
            }}
          />
          <AnatomyTextFieldPassword
            label={t("password_recovery.new_password")}
            value={newPassword}
            maxLength={72}
            autoComplete="new-password"
            helperText={t("profile.password_help")}
            error={errors.newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              setErrors({});
            }}
          />
          <AnatomyTextFieldPassword
            label={t("password_recovery.confirm_password")}
            value={confirmation}
            maxLength={72}
            autoComplete="new-password"
            error={errors.confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value);
              setErrors({});
            }}
          />
        </section>
      </fieldset>
      <section className="rounded-2xl border border-border bg-surface-muted p-4">
        <h3 className="mb-4 font-semibold text-text-main">
          {t("profile.readonly")}
        </h3>
        <dl className="space-y-3">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold text-text-muted">{label}</dt>
              <dd className="break-words text-sm text-text-main">
                {value || t("profile.not_set")}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <AnatomyButton
        type="submit"
        fullWidth
        isLoading={busy}
        disabled={!changed}
      >
        {t("common.save")}
      </AnatomyButton>
    </form>
  );
}

export default function ProfilePanel({
  userId,
  onClose,
}: {
  userId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const changeBusy = useCallback((value: boolean) => {
    busyRef.current = value;
    setBusy(value);
  }, []);
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useCallback(() => {
    if (!busyRef.current) onClose();
  }, [onClose]);
  useDialogAccessibility(true, ref, close);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  const query = useQuery({
    queryKey: ["own-profile", userId],
    queryFn: async ({ signal }) => {
      const profile = await ownProfileService.get(signal);
      if (profile.id !== userId) throw new Error(t("profile.load_error"));
      return profile;
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-black/40 backdrop-blur-sm"
      onClick={close}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex h-dvh w-full max-w-lg flex-col bg-background-card text-text-main shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2
            id={titleId}
            className="flex items-center gap-2 text-xl font-bold"
          >
            <UserIcon className="h-5 w-5" aria-hidden="true" />
            {t("profile.title")}
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={close}
            aria-label={t("common.close")}
            className="flex h-11 w-11 items-center justify-center rounded-control hover:bg-surface-muted disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {query.isPending ? (
            <p role="status">{t("profile.loading")}</p>
          ) : query.isError ? (
            <div role="alert" className="space-y-4">
              <p>{t("profile.load_error")}</p>
              <AnatomyButton onClick={() => void query.refetch()}>
                {t("profile.retry")}
              </AnatomyButton>
            </div>
          ) : (
            <ProfileForm
              key={userId}
              profile={query.data}
              onBusyChange={changeBusy}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
