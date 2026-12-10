import type { Target } from "@/features/targets/types";
import { dateOnly } from "@/shared/lib/format";

const DAY = 86_400_000;
/** Counts per Tehran calendar day for the last `days` days (oldest → newest). */
export function perDay(items: { at?: string | null }[], days = 7, now = Date.now()): number[] {
  const keys = Array.from({ length: days }, (_, i) => dateOnly(new Date(now - (days - 1 - i) * DAY).toISOString()));
  const map = new Map(keys.map((k) => [k, 0]));
  items.forEach((i) => { if (!i.at) return; const k = dateOnly(i.at); if (map.has(k)) map.set(k, (map.get(k) ?? 0) + 1); });
  return keys.map((k) => map.get(k) ?? 0);
}

const stamp = (t: Target) => t.UpdatedAt ?? t.SearchFrom;
const won = (t: Target) => t.Status === "RESERVED" || t.Status === "COMPLETED";

export interface DashStats {
  /** 0–100, or null when nothing finished yet. `scope` tells whether it is today's or overall. */
  success: { pct: number | null; scope: "today" | "all"; series: number[] };
  tickets: { count: number; deltaPct: number | null; series: number[] };
  activeTargets: { count: number; series: number[] };
}

export function deriveStats(list: Target[], now = Date.now()): DashStats {
  const today = dateOnly(new Date(now).toISOString());
  const finished = list.filter((t) => won(t) || t.Status === "FAILED");
  const todays = finished.filter((t) => dateOnly(stamp(t)) === today);
  const base = todays.length ? todays : finished;
  const pct = base.length ? Math.round((base.filter(won).length / base.length) * 100) : null;

  // cumulative success rate over the last 7 days → a meaningful sparkline even with few targets
  const raw = Array.from({ length: 7 }, (_, i) => {
    const end = dateOnly(new Date(now - (6 - i) * DAY).toISOString());
    const upto = finished.filter((t) => dateOnly(stamp(t)) <= end);
    return upto.length ? (upto.filter(won).length / upto.length) * 100 : null;
  });
  const firstKnown = raw.find((v) => v != null) ?? 0;
  const series = raw.map((v) => v ?? firstKnown);

  const wonList = list.filter(won);
  const ticketCount = wonList.reduce((n, t) => n + (t.PassengerCount || 1), 0);
  const week = (from: number, to: number) => wonList.filter((t) => { const x = new Date(stamp(t)).getTime(); return x >= now - from * DAY && x < now - to * DAY; }).reduce((n, t) => n + (t.PassengerCount || 1), 0);
  const cur = week(7, 0), prev = week(14, 7);

  const active = list.filter((t) => t.Status === "ACTIVE");
  return {
    success: { pct, scope: todays.length ? "today" : "all", series },
    tickets: { count: ticketCount, deltaPct: prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null, series: perDay(wonList.map((t) => ({ at: stamp(t) }))) },
    activeTargets: { count: active.length, series: perDay(list.map((t) => ({ at: t.CreatedAt ?? t.SearchFrom }))) },
  };
}
