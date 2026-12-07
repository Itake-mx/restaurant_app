import type { ApiResponse } from "../data/models/api/api.types";

const baseUrl = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/$/, "");
export class AccountDeletionError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("Account deletion request failed.");
    this.status = status;
  }
}
async function post<T>(
  path: string,
  body: object,
  signal?: AbortSignal,
): Promise<T> {
  // Deliberately isolated from dashboard axios interceptors, credentials and token refresh.
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal,
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new AccountDeletionError(response.status);
  const result = (await response.json()) as ApiResponse<T>;
  if (!result || !("data" in result)) throw new AccountDeletionError(502);
  return result.data;
}
export interface DeletionProof {
  token: string;
  expiresIn: number;
  phone: string;
}
export const accountDeletionService = {
  requestCode(phone: string, signal?: AbortSignal) {
    return post<{ status: string }>(
      "/auth/send-otp",
      { phone, profile: "customer" },
      signal,
    );
  },
  verify(phone: string, password: string, code: string, signal?: AbortSignal) {
    return post<DeletionProof>(
      "/auth/account-deletion/verify",
      { phone, password, code },
      signal,
    );
  },
  confirm(token: string, signal?: AbortSignal) {
    return post<{ success: boolean }>(
      "/auth/account-deletion/confirm",
      { token, confirmation: true },
      signal,
    );
  },
};
