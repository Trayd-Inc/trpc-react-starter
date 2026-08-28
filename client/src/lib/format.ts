import type { Day } from "../../../server/src/scheduler/types.js";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Dollars -> "$1,234.56" */
export function money(n: number): string {
  return usd.format(n);
}

/** Minutes -> hours with one decimal, e.g. 390 -> "6.5h", 480 -> "8.0h" */
export function hours(minutes: number): string {
  return `${(minutes / 60).toFixed(1)}h`;
}

/** "plumber" -> "Plumber" */
export function tradeLabel(trade: string): string {
  if (trade.length === 0) return trade;
  return trade.charAt(0).toUpperCase() + trade.slice(1);
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;

/** 0 -> "Mon" .. 4 -> "Fri" */
export function dayLabel(day: Day | number): string {
  return DAY_LABELS[day] ?? `Day ${day}`;
}
