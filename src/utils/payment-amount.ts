/** Plain pesos, with an optional decimal separator; thousands separators are never inferred. */
export function parsePaymentAmount(value: string): number | null {
  const input = value.trim();
  if (!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(input)) return null;
  const number = Number(input.replace(",", "."));
  return Number.isFinite(number) && number > 0 && number <= 99999999.99
    ? Math.round(number * 100) / 100
    : null;
}
