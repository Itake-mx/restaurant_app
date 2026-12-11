import type { ApiResponse } from "../data/models/api/api.types";
import axiosClient from "./api/axiosClient";
export interface EmailTemplateField {
  name: string;
  type: "text" | "textarea" | "email" | "number" | "datetime" | "select";
  required: boolean;
  maxLength: number;
  pattern?: string;
  min?: number;
  max?: number;
  options?: string[];
}
export interface EmailTemplateDefinition {
  id: string;
  fields: EmailTemplateField[];
}
export interface EmailTemplatePreview {
  email: string;
  template: string;
  fields: Record<string, string>;
}
export interface EmailPreviewResult {
  template: string;
  status: "accepted" | "failed";
  failure?: {
    code: string;
    smtpCode?: string;
    smtpResponseCode?: number;
    requestId?: string;
  };
}
const base = "/admin/system-health/email-templates";
export const emailTemplatesService = {
  async catalog(signal?: AbortSignal) {
    return (
      await axiosClient.get<
        unknown,
        ApiResponse<{ templates: EmailTemplateDefinition[] }>
      >(base, { signal })
    ).data;
  },
  async send(payload: EmailTemplatePreview) {
    return (
      await axiosClient.post<unknown, ApiResponse<EmailPreviewResult>>(
        `${base}/send`,
        {
          email: payload.email.trim(),
          template: payload.template,
          fields: payload.fields,
        },
      )
    ).data;
  },
};
