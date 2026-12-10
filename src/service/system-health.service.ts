import type { ApiResponse } from "../data/models/api/api.types";
import axiosClient from "./api/axiosClient";
export type ReviewStatus = "pending" | "reviewed" | "resolved" | "cancelled";
export type PushProfile = "customer" | "driver";
export interface HealthSummary {
  database: string;
  otp: {
    enabled: boolean;
    providerConfigured: boolean;
    webhookConfigured: boolean;
    pendingReview: number;
  };
  push: { customerConfigured: boolean; driverConfigured: boolean };
}
export interface OtpAttempt {
  id: string;
  caseId: string;
  channel: "sms" | "whatsapp" | "voice";
  automatic: boolean;
  sendStatus: string;
  reference: string | null;
  requestId: string | null;
  errorCode: string | null;
  providerState: string | null;
  action: string | null;
  attemptsRemaining: number | null;
  resendAvailableIn: number | null;
  expiresAt: string | null;
  createdAt: string;
  deliveryStatus: string;
  providerStatus: number | null;
  deliveryOccurredAt: string | null;
}
export interface OtpCase {
  id: string;
  phone: string;
  profile: PushProfile;
  reviewStatus: ReviewStatus;
  managementVersion: number;
  createdAt: string;
  verifiedAt: string | null;
  fallbackState: string | null;
  attempts: OtpAttempt[];
}
export interface OtpDetail extends OtpCase {
  history: {
    id: string;
    actorName: string;
    fromStatus: ReviewStatus;
    toStatus: ReviewStatus;
    comment: string | null;
    createdAt: string;
  }[];
}
export interface OtpFilters {
  page: number;
  limit: number;
  status?: ReviewStatus;
  phone?: string;
  profile?: PushProfile;
  delivery?: "all" | "failed";
}
export interface HealthPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
export interface PushRecipient {
  id: string;
  phone: string;
  name: string;
  profile: PushProfile;
  hasDevice: boolean;
}
export interface PushDispatch {
  id: string;
  phone: string;
  profile: PushProfile;
  title: string;
  body: string;
  priority: "normal" | "high";
  status: "processing" | "accepted" | "failed" | "no_token" | "uncertain";
  messageId: string | null;
  errorCode: string | null;
  actorName: string;
  createdAt: string;
  completedAt: string | null;
  deviceDelivery: "unknown";
}
export interface PushPayload {
  requestId: string;
  userId: string;
  title: string;
  body: string;
  priority: "normal" | "high";
}
export interface HealthPaymentRestaurant {
  id: string;
  name: string;
  email: string | null;
  ownerEmail: string | null;
  logoUrl: string | null;
  status: string;
  debtAmount: number;
  updatedAt: string;
}
export interface HealthPaymentsFilters {
  page: number;
  limit: number;
  search?: string;
  balance?: "all" | "outstanding";
}
export interface HealthPaymentsPage extends HealthPage<HealthPaymentRestaurant> {
  currency: "MXN";
  totals: {
    totalDebt: number;
    restaurantsCount: number;
    outstandingCount: number;
  };
}
const base = "/admin/system-health";
async function get<T>(path: string, params?: object, signal?: AbortSignal) {
  return (
    await axiosClient.get<unknown, ApiResponse<T>>(`${base}${path}`, {
      params,
      signal,
    })
  ).data;
}
export const systemHealthService = {
  payments: (filters: HealthPaymentsFilters, signal?: AbortSignal) =>
    get<HealthPaymentsPage>("/payments", filters, signal),
  summary: (signal?: AbortSignal) =>
    get<HealthSummary>("/summary", undefined, signal),
  otpList: (filters: OtpFilters, signal?: AbortSignal) =>
    get<HealthPage<OtpCase>>("/otp", filters, signal),
  otpDetail: (id: string, signal?: AbortSignal) =>
    get<OtpDetail>(`/otp/${encodeURIComponent(id)}`, undefined, signal),
  async review(
    id: string,
    payload: {
      status: ReviewStatus;
      comment?: string;
      expectedVersion: number;
    },
  ) {
    return (
      await axiosClient.patch<unknown, ApiResponse<OtpDetail>>(
        `${base}/otp/${encodeURIComponent(id)}/review`,
        payload,
      )
    ).data;
  },
  recipients: (phone: string, profile: PushProfile, signal?: AbortSignal) =>
    get<PushRecipient[]>("/push/recipients", { phone, profile }, signal),
  async sendPush(payload: PushPayload) {
    return (
      await axiosClient.post<unknown, ApiResponse<PushDispatch>>(
        `${base}/push`,
        payload,
      )
    ).data;
  },
  pushHistory: (page: number, signal?: AbortSignal) =>
    get<HealthPage<PushDispatch>>("/push", { page, limit: 20 }, signal),
};
