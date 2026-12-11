import type { ApiResponse } from "../data/models/api/api.types";
import axiosClient from "./api/axiosClient";

export interface ManualPaymentRequest {
  id: string;
  restaurantId: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  recipientEmail: string;
  status: "pending" | "paid" | "cancelled";
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdBy: string;
  paidBy: string | null;
  paidAt: string | null;
  transactionId: string | null;
  emailStatus: "pending" | "sending" | "sent" | "failed";
  emailSentAt: string | null;
  emailAttemptedAt: string | null;
  createdAt: string;
}
export interface CreateManualPayment {
  requestId: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  recipientEmail: string;
}
const base = (restaurantId: string) =>
  `/payments/restaurant/${encodeURIComponent(restaurantId)}`;
export const manualPaymentsService = {
  async list(restaurantId: string, signal?: AbortSignal) {
    const res = await axiosClient.get<
      unknown,
      ApiResponse<ManualPaymentRequest[]>
    >(`${base(restaurantId)}/manual`, { signal });
    return res.data;
  },
  async create(restaurantId: string, data: CreateManualPayment) {
    const { requestId, accountNumber, accountHolder, amount, recipientEmail } =
      data;
    const res = await axiosClient.post<
      unknown,
      ApiResponse<ManualPaymentRequest>
    >(`${base(restaurantId)}/manual`, {
      requestId,
      accountNumber: accountNumber.trim(),
      accountHolder: accountHolder.trim(),
      amount,
      recipientEmail: recipientEmail.trim(),
    });
    return res.data;
  },
  async send(restaurantId: string, id: string) {
    const res = await axiosClient.post<
      unknown,
      ApiResponse<ManualPaymentRequest>
    >(`${base(restaurantId)}/manual/${encodeURIComponent(id)}/email`);
    return res.data;
  },
  async markPaid(restaurantId: string, id: string) {
    const res = await axiosClient.patch<
      unknown,
      ApiResponse<{ request: ManualPaymentRequest; balance: number }>
    >(`${base(restaurantId)}/manual/${encodeURIComponent(id)}/paid`);
    return res.data;
  },
  async cancel(restaurantId: string, id: string, reason: string) {
    const res = await axiosClient.patch<unknown, ApiResponse<ManualPaymentRequest>>(
      `${base(restaurantId)}/manual/${encodeURIComponent(id)}/cancel`,
      { reason: reason.trim() },
    );
    return res.data;
  },
  async contact(restaurantId: string) {
    const res = await axiosClient.get<unknown, ApiResponse<{ email: string }>>(
      `${base(restaurantId)}/administrator-contact`,
    );
    return res.data;
  },
};
