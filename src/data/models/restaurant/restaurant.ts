import type { Category } from "../../../service/category.service";
import type { CommissionType } from "../../../service/restaurant.service";
import type { User } from "../user/user";

export const PriceRange = {
  INEXPENSIVE: '$',
  MODERATE: '$$',
  EXPENSIVE: '$$$',
  VERY_EXPENSIVE: '$$$$',
} as const;

export type PriceRange = typeof PriceRange[keyof typeof PriceRange];

export interface Restaurant {
  id: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  user?: User;
  name: string;
  description?: string;
  email?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  priceRange: PriceRange;
  rfc?: string;
  legalName?: string;
  responsibleName?: string;
  responsiblePhone?: string;
  streetAddress: string;
  colony: string;
  city: string;
  state: string;
  zipCode: string;
  lat: number;
  lng: number;
  isOpen: boolean;
  averagePrepTimeMin: number;
  stripeAccountId?: string;
  stripeOnboardingCompleted: boolean;
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  publicPhone?: string;
  privatePhone?: string;
  status: string;
  categories?: Category[];
    deliveryFee?: number;
  commissionValue?: string | number;
  commissionType?: CommissionType;
  stripeFeePct?: number;
  stripeFeeFixed?: number;
}
