import type { ApiResponse } from "../data/models/api/api.types";

const baseUrl = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/$/, "");

export class PasswordRecoveryError extends Error {
  readonly status: number;

  constructor(status: number) {
    super("Password recovery request failed.");
    this.status = status;
  }
}

async function post<T>(
  path: string,
  body: object,
  signal?: AbortSignal,
): Promise<T> {
  // Recovery is public: stale dashboard tokens must not refresh or interrupt it.
  const response = await fetch(`${baseUrl}/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal,
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new PasswordRecoveryError(response.status);
  const result = (await response.json()) as ApiResponse<T>;
  if (
    !result ||
    typeof result !== "object" ||
    !("data" in result) ||
    !result.data
  ) {
    throw new PasswordRecoveryError(502);
  }
  return result.data;
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const passwordRecoveryService = {
  async requestCode(
    email: string,
    signal?: AbortSignal,
    identifier?: string,
  ): Promise<void> {
    const result = await post<{ status: string }>(
      "forgot-password",
      {
        email: normalizeEmail(email),
        ...(identifier?.trim() ? { identifier: identifier.trim() } : {}),
      },
      signal,
    );
    if (result.status !== "OK") throw new PasswordRecoveryError(502);
  },

  async validateCode(
    email: string,
    code: string,
    signal?: AbortSignal,
    identifier?: string,
  ): Promise<void> {
    const result = await post<{ valid: boolean; status: string }>(
      "validate-code",
      {
        email: normalizeEmail(email),
        code,
        ...(identifier?.trim() ? { identifier: identifier.trim() } : {}),
      },
      signal,
    );
    if (result.valid !== true || result.status !== "OK")
      throw new PasswordRecoveryError(502);
  },

  async resetPassword(
    email: string,
    code: string,
    newPassword: string,
    signal?: AbortSignal,
    identifier?: string,
  ): Promise<void> {
    const result = await post<{ status: string }>(
      "reset-password",
      {
        email: normalizeEmail(email),
        code,
        newPassword,
        ...(identifier?.trim() ? { identifier: identifier.trim() } : {}),
      },
      signal,
    );
    if (result.status !== "OK") throw new PasswordRecoveryError(502);
  },
};
