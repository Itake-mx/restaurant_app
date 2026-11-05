import type { ApiResponse } from "../data/models/api/api.types";
import axiosClient from "./api/axiosClient";

export type SupportStatus = "pending" | "resolved" | "cancelled";
export type SupportSource = "customer_mobile" | "courier_mobile";
export interface SupportFilters {
  status?: SupportStatus;
  source?: SupportSource;
  search?: string;
  page: number;
  limit: number;
}
export interface SupportRequestSummary {
  id: string;
  referenceCode: string;
  source: SupportSource;
  status: SupportStatus;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  preview: string;
  createdAt: string;
  updatedAt: string | null;
  managementVersion: number;
  emailStatus: "pending" | "sent" | "failed";
}
export interface SupportRequestDetail extends SupportRequestSummary {
  message: string;
  platform: string | null;
  osVersion: string | null;
  appVersion: string | null;
  buildNumber: string | null;
  deviceModel: string | null;
  resolvedAt: string | null;
  history: {
    id: string;
    fromStatus: SupportStatus;
    toStatus: SupportStatus;
    comment: string;
    actorName: string;
    createdAt: string;
  }[];
}
export interface SupportRequestPage {
  items: SupportRequestSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
export interface SupportUpdate {
  status: SupportStatus;
  comment: string;
  expectedVersion: number;
}

const path = "/admin/support-requests";
export const supportService = {
  async list(filters: SupportFilters, signal?: AbortSignal) {
    const response = await axiosClient.get<
      unknown,
      ApiResponse<SupportRequestPage>
    >(path, { params: filters, signal });
    return response.data;
  },
  async detail(id: string, signal?: AbortSignal) {
    const response = await axiosClient.get<
      unknown,
      ApiResponse<SupportRequestDetail>
    >(`${path}/${encodeURIComponent(id)}`, { signal });
    return response.data;
  },
  async update(id: string, data: SupportUpdate) {
    const response = await axiosClient.patch<
      unknown,
      ApiResponse<SupportRequestDetail>
    >(`${path}/${encodeURIComponent(id)}/status`, {
      status: data.status,
      comment: data.comment.trim(),
      expectedVersion: data.expectedVersion,
    });
    return response.data;
  },
};
