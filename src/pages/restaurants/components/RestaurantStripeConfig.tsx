import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import AnatomyButton from "../../../components/anatomy/AnatomyButton";
import AnatomyTextField from "../../../components/anatomy/AnatomyTextField";
import { queryKeys } from "../../../config/query.keys";
import type { Restaurant } from "../../../data/models/restaurant/restaurant";
import { restaurantService } from "../../../service/restaurant.service";
import { useErrorHandler } from "../../../hooks/use.error.handler";
import { useToastStore } from "../../../store/toast.store";
import { useAppStore } from "../../../store/app.store";
import RestaurantAdminDialog from "./RestaurantAdminDialog";

function StripeForm({ restaurant }: { restaurant: Restaurant }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const addToast = useToastStore((state) => state.addToast);
  const [accountId, setAccountId] = useState(restaurant.stripeAccountId ?? "");
  const [flags, setFlags] = useState({
    stripeOnboardingCompleted: restaurant.stripeOnboardingCompleted,
    stripeChargesEnabled: restaurant.stripeChargesEnabled,
    stripePayoutsEnabled: restaurant.stripePayoutsEnabled,
  });
  const [accountError, setAccountError] = useState(false);
  const mutation = useMutation({
    mutationFn: () =>
      restaurantService.updateStripeConfig(restaurant.id, {
        ...flags,
        stripeAccountId: accountId.trim() || null,
      }),
    onSuccess: (updated) => {
      client.setQueryData(queryKeys.restaurants.detail(restaurant.id), updated);
      void client.invalidateQueries({ queryKey: queryKeys.restaurants.all });
      const active = useAppStore.getState().activeRestaurant;
      if (active?.id === updated.id)
        useAppStore
          .getState()
          .setActiveRestaurant({
            ...active,
            ...flags,
            stripeAccountId: updated.stripeAccountId,
          });
      addToast(t("restaurant_billing.stripe_saved"), "success");
    },
    onError: handleError,
  });
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const invalid =
          !!accountId.trim() && !/^acct_[A-Za-z0-9]+$/.test(accountId.trim());
        setAccountError(invalid);
        if (!invalid && !mutation.isPending) mutation.mutate();
      }}
    >
      <p className="text-sm text-text-muted">
        {t("restaurant_billing.stripe_help")}
      </p>
      <fieldset disabled={mutation.isPending} className="space-y-4">
        {(
          [
            "stripeOnboardingCompleted",
            "stripeChargesEnabled",
            "stripePayoutsEnabled",
          ] as const
        ).map((key) => (
          <label
            key={key}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border p-3"
          >
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={flags[key]}
              onChange={(event) =>
                setFlags((old) => ({ ...old, [key]: event.target.checked }))
              }
            />
            <span>{t(`restaurant_billing.${key}`)}</span>
          </label>
        ))}
        <AnatomyTextField
          label={t("restaurant_billing.stripe_account")}
          placeholder="acct_…"
          value={accountId}
          onChange={(event) => {
            setAccountId(event.target.value);
            setAccountError(false);
          }}
          error={
            accountError
              ? t("restaurant_billing.invalid_account_id")
              : undefined
          }
          helperText={t("restaurant_billing.account_optional")}
        />
      </fieldset>
      <p className="text-sm text-text-muted">
        {t("restaurant_billing.visibility_note", { status: restaurant.status })}
      </p>
      <AnatomyButton type="submit" isLoading={mutation.isPending}>
        {t("common.save")}
      </AnatomyButton>
    </form>
  );
}
export default function RestaurantStripeConfig({
  restaurantId,
  name,
  onClose,
}: {
  restaurantId: string;
  name: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: queryKeys.restaurants.detail(restaurantId),
    queryFn: () => restaurantService.getById(restaurantId),
    staleTime: 0,
    refetchOnMount: "always",
  });
  return (
    <RestaurantAdminDialog
      title={`${t("restaurant_billing.stripe_config")} · ${name}`}
      onClose={onClose}
    >
      {query.isPending || !query.isFetchedAfterMount ? (
        <p role="status">{t("common.loading")}</p>
      ) : query.isError || !query.data ? (
        <div role="alert">
          <p>{t("restaurant_billing.load_error")}</p>
          <AnatomyButton onClick={() => void query.refetch()}>
            {t("orders.retry_detail")}
          </AnatomyButton>
        </div>
      ) : (
        <StripeForm key={restaurantId} restaurant={query.data} />
      )}
    </RestaurantAdminDialog>
  );
}
