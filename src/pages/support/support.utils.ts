import type { SupportStatus } from "../../service/support.service";

export const supportStatuses: SupportStatus[] = [
  "pending",
  "resolved",
  "cancelled",
];

export function supportDate(date: string | null, language: string) {
  if (!date || Number.isNaN(Date.parse(date))) return "—";
  return new Intl.DateTimeFormat(
    language.startsWith("es") ? "es-MX" : "en-US",
    {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Mexico_City",
    },
  ).format(new Date(date));
}
