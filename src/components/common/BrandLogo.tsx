import { APP_NAME, BRAND_ASSETS } from '../../config/brand';

export default function BrandLogo({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  if (compact) return <img src={BRAND_ASSETS.icon} alt={APP_NAME} className={`object-contain ${className}`} />;
  return <span className={`inline-block ${className}`}>
    <img src={BRAND_ASSETS.logo} alt={APP_NAME} className="h-full w-full object-contain dark:hidden" />
    <img src={BRAND_ASSETS.logoDark} alt={APP_NAME} className="hidden h-full w-full object-contain dark:block" />
  </span>;
}
