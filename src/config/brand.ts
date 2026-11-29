// Public display branding only; never contains service credentials.
export const APP_NAME = import.meta.env.VITE_APP_NAME?.trim() || 'Itake';
export const BRAND_ASSETS = {
  logo: '/branding/itake-logo.svg',
  logoDark: '/branding/itake-logo-dark.png',
  icon: '/branding/itake-icon.svg',
} as const;
