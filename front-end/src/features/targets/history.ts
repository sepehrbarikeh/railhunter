import type { Target, TargetStatus } from "@/features/targets/types";

/** True while a RESERVED target's ten-minute payment window is still open. */
export const paymentOpen = (t: Target, now: number) => !!t.PaymentExpiresAt && new Date(t.PaymentExpiresAt).getTime() > now;

/**
 * A target belongs to the history tab once it can no longer do anything:
 * finished (COMPLETED/FAILED), a reservation whose payment window closed, or an
 * ACTIVE/STOPPED target whose search window already ended.
 */
export function isHistory(t: Target, now: number): boolean {
  if (t.Status === "COMPLETED" || t.Status === "FAILED") return true;
  if (t.Status === "RESERVED") return !!t.PaymentExpiresAt && !paymentOpen(t, now);
  return new Date(t.SearchTo).getTime() < now;
}

/** What the history tab shows as a status: a lapsed ACTIVE/STOPPED target is "expired". */
export type HistoryKind = TargetStatus | "EXPIRED";
export const historyKind = (t: Target): HistoryKind =>
  t.Status === "SCHEDULED" || t.Status === "ACTIVE" || t.Status === "STOPPED" ? "EXPIRED" : t.Status;
export const HISTORY_KIND_LABEL: Record<HistoryKind, string> = {
  COMPLETED: "تکمیل شده", FAILED: "ناموفق", RESERVED: "رزرو (مهلت پرداخت تمام شد)", EXPIRED: "بازهٔ جستجو تمام شد", SCHEDULED: "زمان‌بندی شده", ACTIVE: "فعال", STOPPED: "متوقف",
};
