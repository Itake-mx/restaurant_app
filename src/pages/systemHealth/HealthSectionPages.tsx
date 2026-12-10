import { useTranslation } from "react-i18next";
import BasePageLayout from "../../components/layout/BaseLayout";
import OtpHealthPanel from "./OtpHealthPanel";
import PushHealthPanel from "./PushHealthPanel";
import PaymentsHealthPanel from "./PaymentsHealthPanel";
export function OtpHealthPage() {
  const { t } = useTranslation();
  return (
    <BasePageLayout
      title={t("health.otp_title")}
      subtitle={t("health.subtitle")}
    >
      <OtpHealthPanel />
    </BasePageLayout>
  );
}
export function PushHealthPage() {
  const { t } = useTranslation();
  return (
    <BasePageLayout
      title={t("health.push_title")}
      subtitle={t("health.subtitle")}
    >
      <PushHealthPanel />
    </BasePageLayout>
  );
}
export function PaymentsHealthPage() {
  const { t } = useTranslation();
  return (
    <BasePageLayout
      title={t("health.payments.title")}
      subtitle={t("health.subtitle")}
    >
      <PaymentsHealthPanel />
    </BasePageLayout>
  );
}
