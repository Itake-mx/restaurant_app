import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Mail } from "lucide-react";
import AnatomyButton from "../anatomy/AnatomyButton";
import { manualPaymentsService } from "../../service/manual-payments.service";
import { useErrorHandler } from "../../hooks/use.error.handler";

export default function ContactAdministratorButton({
  restaurantId,
  restaurantName,
  amount,
}: {
  restaurantId: string;
  restaurantName: string;
  amount: number;
}) {
  const { t } = useTranslation();
  const { handleError } = useErrorHandler();
  const [contact, setContact] = useState<{
    restaurantId: string;
    email: string;
  } | null>(null);
  const mutation = useMutation({
    mutationFn: () => manualPaymentsService.contact(restaurantId),
    onSuccess: (data) => setContact({ restaurantId, email: data.email }),
    onError: handleError,
  });
  const email =
    contact?.restaurantId === restaurantId ? contact.email : undefined;
  const body = t("restaurant_billing.contact_body", {
    restaurant: restaurantName,
    id: restaurantId,
    amount: amount.toFixed(2),
  });
  return (
    <div className="space-y-3">
      <AnatomyButton
        fullWidth
        isLoading={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        <Mail className="mr-2 h-4 w-4" />
        {t("restaurant_billing.contact_admin")}
      </AnatomyButton>
      {email && (
        <a
          className="block break-all text-center text-sm font-semibold text-primary underline"
          href={`mailto:${email}?subject=${encodeURIComponent(t("restaurant_billing.contact_subject", { restaurant: restaurantName }))}&body=${encodeURIComponent(body)}`}
        >
          {email}
        </a>
      )}
    </div>
  );
}
