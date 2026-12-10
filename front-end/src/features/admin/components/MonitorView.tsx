"use client";
import { Database, Gauge, Cpu, CalendarClock, Train, BarChart3, type LucideIcon } from "lucide-react";
import { useMonitor } from "@/features/admin/hooks";
import { faDateTime, faNum } from "@/shared/lib/format";
import { card, ErrorState, PageHeader, Skeleton } from "@/shared/ui";
import type { MonitorSnapshot } from "@/features/admin/types";

const CHECKS: [keyof MonitorSnapshot, string, LucideIcon][] = [["database", "پایگاه داده", Database], ["worker", "ورکر", Cpu], ["scheduler", "زمان‌بند", CalendarClock], ["raja_provider", "سرویس راجا", Train], ["metrics", "متریک‌ها", BarChart3]];
export function MonitorView() {
  const { data: s, error, mutate } = useMonitor();
  return (
    <>
      <PageHeader title="مانیتور سیستم" subtitle={s ? `آخرین بروزرسانی: ${faDateTime(s.time)}` : "بروزرسانی خودکار هر ۱۰ ثانیه"} />
      {error && !s && <ErrorState message={error.message} onRetry={() => mutate()} />}
      {!s && !error && <Skeleton className="h-32" />}
      {s && <>
        <div className={`${card} flex items-center gap-3 p-5 text-xl font-extrabold ${s.status === "ready" ? "bg-linear-to-l from-emerald-50 to-transparent text-emerald-700" : "bg-linear-to-l from-orange-50 to-transparent text-orange-700"}`}>
          <span className={`h-3 w-3 animate-pulse rounded-full ${s.status === "ready" ? "bg-emerald-500" : "bg-orange-500"}`} />{s.status === "ready" ? "همه‌چیز سالم است" : "سیستم در حالت نیمه‌فعال (degraded)"}
        </div>
        {error && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-700">ارتباط برقرار نشد؛ آخرین داده نمایش داده می‌شود.</p>}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {CHECKS.map(([k, label, Icon]) => (
            <div key={k} className={card + " flex items-center justify-between p-4"}>
              <span className="flex items-center gap-2.5 text-sm font-medium text-slate-600"><Icon size={18} className="text-slate-400" />{label}</span>
              <span className={`h-3 w-3 rounded-full ${s[k] ? "bg-emerald-500 shadow-[0_0_0_4px_rgb(16_185_129/.15)]" : "bg-red-500 shadow-[0_0_0_4px_rgb(239_68_68/.15)]"}`} />
            </div>))}
          <div className={card + " p-4"}><div className="flex items-center gap-2 text-sm text-slate-500"><Gauge size={18} className="text-slate-400" />تارگت‌های فعال</div><div className="mt-1 text-3xl font-extrabold tabular-nums">{faNum(s.active_targets)}</div></div>
        </div></>}
    </>
  );
}
