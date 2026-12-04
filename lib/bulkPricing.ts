export type BulkPriceMode = "percentage" | "amount" | "set";
export const MAX_RENTAL_PRICE = 1000000;
export function calculateBulkPrice(current: number, mode: BulkPriceMode, value: number): number | null {
  if (!Number.isFinite(current) || current < 0 || !Number.isFinite(value)) return null;
  const raw = mode === "percentage" ? current * (1 + value / 100) : mode === "amount" ? current + value : mode === "set" ? value : NaN;
  const next = Math.round((raw + Number.EPSILON) * 100) / 100;
  return Number.isFinite(next) && next >= 0 && next <= MAX_RENTAL_PRICE ? next : null;
}
