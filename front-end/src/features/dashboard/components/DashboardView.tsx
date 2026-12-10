"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowLeft, Bell, CheckCheck, Clock, Pause, Pencil, Play, Plus, Rocket, ShieldCheck, SlidersHorizontal, Target as TargetIcon, Ticket, Trash2, TrainFront, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { dashboardApi } from "@/features/dashboard/api";
import { targets } from "@/features/targets/api";
import { refreshTargets, useTargets } from "@/features/targets/hooks";
import { TargetFormModal, type TargetModalState } from "@/features/targets/components/TargetFormModal";
import { useNotifications } from "@/features/notifications/hooks";
import type { AppNotification } from "@/features/notifications/types";
import type { Target, TargetStatus } from "@/features/targets/types";
import { Badge, notify, Skeleton, STATUS_LABEL, useConfirm } from "@/shared/ui";
import { faAgo, faNum, faNumericDateTime } from "@/shared/lib/format";
import { deriveStats } from "@/features/dashboard/stats";
import { useSystemState, type SystemState } from "@/features/dashboard/hooks";
import { Sparkline } from "./Sparkline";

/* ------------------------------------------------------------------ hero */
function Hero() {
  return (
    <section className="rh-hero glass">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/hero-train.jpg" alt="" className="rh-hero-img" fetchPriority="high" />
      <div className="rh-hero-copy">
        <h1 className="text-2xl font-extrabold text-[#fff] sm:text-[30px]">رزرو سریع‌تر، سفر مطمئن‌تر</h1>
        <p className="mt-2 max-w-md text-sm leading-7 text-[#e3f6f8]">تارگتت را بساز تا RailHunter بلیت را برایت شکار کند.</p>
        <Link href="/targets?new=1" className="rh-cta mt-4">شروع به استفاده<Rocket size={18} /></Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- stat cards */
type Tone = { color: string; from: string; border: string; icon: string };
const TONES: Record<"green" | "blue" | "purple" | "cyan", Tone> = {
  green: { color: "#1fb866", from: "rgb(31 184 102 / .12)", border: "rgb(31 184 102 / .22)", icon: "linear-gradient(135deg,#1fd16f,#0f9d55)" },
  blue: { color: "#3b82f6", from: "rgb(59 130 246 / .11)", border: "rgb(59 130 246 / .2)", icon: "linear-gradient(135deg,#3b82f6,#2753d8)" },
  purple: { color: "#e9a30c", from: "rgb(251 191 36 / .15)", border: "rgb(233 163 12 / .26)", icon: "linear-gradient(135deg,#f59e0b,#d97706)" },
  cyan: { color: "#0ea5c4", from: "rgb(34 211 238 / .13)", border: "rgb(14 165 196 / .24)", icon: "linear-gradient(135deg,#1fb6e8,#1274c9)" },
};
function StatCard({ tone, icon: Icon, label, value, delta, series, loading }: { tone: keyof typeof TONES; icon: LucideIcon; label: string; value: string; delta?: number | null; series: number[]; loading?: boolean }) {
  const t = TONES[tone];
  return (
    <article className="rh-stat" style={{ "--tone": t.color, background: `linear-gradient(150deg, ${t.from}, #fff 72%)`, borderColor: t.border } as React.CSSProperties}>
      <span className="rh-stat-icon" style={{ background: t.icon, boxShadow: `0 10px 26px -8px ${t.color}` }}><Icon size={26} strokeWidth={2.4} /></span>
      <div className="min-w-0 flex-1">
        <p className="whitespace-nowrap text-[13px] font-semibold text-slate-600">{label}</p>
        {loading ? <Skeleton className="mt-2 h-8 w-20" /> : <p className="mt-0.5 text-[26px] font-black leading-tight text-slate-900">{value}</p>}
        {delta != null && <p className={`flex items-center gap-1 text-[13px] font-bold ${delta >= 0 ? "text-emerald-600" : "text-red-600"}`}>{delta >= 0 ? "↑" : "↓"} {delta >= 0 ? "+" : "-"}{faNum(Math.abs(delta))}٪</p>}
      </div>
      <div className="shrink-0 self-end"><Sparkline data={series} color={t.color} w={92} h={50} /></div>
    </article>
  );
}

/* ---------------------------------------------------------- targets table */
const FILTERS: [TargetStatus | "ALL", string][] = [["ALL", "همه"], ["ACTIVE", "فعال"], ["RESERVED", "رزرو شده"], ["SCHEDULED", "زمان‌بندی شده"], ["STOPPED", "متوقف"], ["COMPLETED", "تکمیل شده"], ["FAILED", "ناموفق"]];
const iconBtn = "grid h-10 w-11 place-items-center rounded-xl border transition active:scale-95 disabled:pointer-events-none disabled:opacity-35";

function TargetsCard({ list, loading, onModal }: { list: Target[]; loading: boolean; onModal: (m: TargetModalState) => void }) {
  const confirm = useConfirm();
  const [filter, setFilter] = useState<TargetStatus | "ALL">("ALL");
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [menu]);

  const rank = (t: Target) => (t.Status === "RESERVED" ? 0 : t.Status === "ACTIVE" ? 1 : t.Status === "SCHEDULED" ? 2 : 3);
  const rows = useMemo(() => list.filter((t) => filter === "ALL" || t.Status === filter)
    .sort((a, b) => rank(a) - rank(b) || new Date(b.UpdatedAt ?? b.SearchFrom).getTime() - new Date(a.UpdatedAt ?? a.SearchFrom).getTime()), [list, filter]);
  const shown = rows.slice(0, 5);

  const run = (fn: () => Promise<unknown>, ok: string) => notify.run(async () => { await fn(); await refreshTargets(); }, ok);
  const remove = async (t: Target) => {
    if (await confirm({ title: "حذف تارگت؟", message: `تارگت «${t.OriginName} ← ${t.DestinationName}» و مسافران آن برای همیشه حذف می‌شود.`, confirmLabel: "حذف", danger: true }))
      run(() => targets.remove(t.ID), "تارگت حذف شد");
  };
  const toggle = (t: Target) => (t.Status === "ACTIVE" ? run(() => targets.pause(t.ID), "تارگت متوقف شد") : run(() => targets.resume(t.ID), t.Status === "SCHEDULED" ? "شکار شروع شد" : "تارگت از سر گرفته شد"));

  return (
    <section className="glass flex min-w-0 flex-col p-4 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-xl font-extrabold text-slate-900">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500/20 text-indigo-600 ring-1 ring-indigo-300/25"><TargetIcon size={22} /></span>
          تارگت‌های شما
        </h2>
        <div className="flex items-center gap-2.5">
          <div ref={menuRef} className="relative">
            <button onClick={() => setMenu((m) => !m)} aria-label="فیلتر وضعیت" aria-expanded={menu} className={`${iconBtn} h-11 w-12 ${filter !== "ALL" ? "border-indigo-400/70 bg-indigo-500/25 text-slate-900" : "border-indigo-300/20 bg-white text-slate-600 hover:bg-slate-100"}`}><SlidersHorizontal size={19} /></button>
            {menu && (
              <div className="absolute end-0 top-full z-20 mt-2 w-44 animate-pop rounded-2xl border border-indigo-300/20 bg-white p-1.5 shadow-lift">
                {FILTERS.map(([k, l]) => <button key={k} onClick={() => { setFilter(k); setMenu(false); }} className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold transition hover:bg-slate-100 ${filter === k ? "text-slate-900" : "text-slate-600"}`}>{l}{filter === k && <CheckCheck size={15} className="text-indigo-600" />}</button>)}
              </div>)}
          </div>
          <button onClick={() => onModal({})} className="rh-cta h-11 px-5 text-sm"><Plus size={18} />افزودن تارگت</button>
        </div>
      </header>

      <div className="rh-table" role="table" aria-label="تارگت‌های شما">
        <div className="rh-tr rh-th" role="row"><span>مسیر</span><span>تعداد مسافر</span><span>وضعیت</span><span>آخرین اجرا</span><span className="text-center">عملیات</span></div>
        {loading ? [0, 1, 2, 3].map((i) => <div key={i} className="px-2 py-2"><Skeleton className="h-14" /></div>)
          : shown.length === 0 ? (
            <div className="grid place-items-center gap-3 px-4 py-12 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-500/15 text-indigo-600 ring-1 ring-indigo-300/20"><Ticket size={26} /></span>
              <p className="font-bold text-slate-900">{filter === "ALL" ? "هنوز تارگتی نساخته‌ای" : "تارگتی با این وضعیت نیست"}</p>
              <p className="text-sm text-slate-500">{filter === "ALL" ? "اولین سفرت را بساز تا شکار بلیت شروع شود." : "فیلتر را تغییر بده."}</p>
            </div>
          ) : shown.map((t) => {
            const live = t.Status === "ACTIVE", canToggle = ["ACTIVE", "STOPPED", "SCHEDULED"].includes(t.Status);
            return (
              <div key={t.ID} className="rh-tr rh-row animate-rise" role="row">
                <Link href={`/targets/${t.ID}`} className="flex min-w-0 items-center gap-3 font-bold text-slate-900 hover:text-indigo-700" role="cell">
                  <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl ${live ? "bg-emerald-500/15 text-emerald-600" : "bg-sky-500/15 text-sky-600"}`}>
                    <TrainFront size={22} />{live && <span className="dot-live absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />}
                  </span>
                  <span className="flex min-w-0 items-center gap-2 truncate">{t.OriginName}<ArrowLeft size={15} className="shrink-0 text-slate-400" />{t.DestinationName}</span>
                </Link>
                <span role="cell" className="rh-cell text-slate-700" data-label="مسافران">{faNum(t.PassengerCount)} نفر</span>
                <span role="cell" className="rh-cell" data-label="وضعیت"><Badge status={t.Status} label={live ? "در حال اجرا" : undefined} /></span>
                <span role="cell" className="rh-cell text-[13px] tabular-nums text-slate-600" data-label="آخرین اجرا"><span dir="ltr" className="inline-block">{faNumericDateTime(t.UpdatedAt ?? t.SearchFrom)}</span></span>
                <span role="cell" className="flex items-center justify-center gap-2">
                  <button aria-label="حذف" title="حذف" onClick={() => remove(t)} className={`${iconBtn} border-red-400/40 bg-red-500/20 text-red-600 hover:bg-red-500/35`}><Trash2 size={17} /></button>
                  <button aria-label={live ? "توقف" : "ازسرگیری"} title={live ? "توقف" : "ازسرگیری"} disabled={!canToggle} onClick={() => toggle(t)} className={`${iconBtn} border-indigo-300/25 bg-white/[.05] text-slate-700 hover:bg-slate-100`}>{live ? <Pause size={17} /> : <Play size={17} />}</button>
                  <button aria-label="ویرایش" title="ویرایش" onClick={() => onModal({ t })} className={`${iconBtn} border-cyan-400/40 bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/35`}><Pencil size={17} /></button>
                </span>
              </div>);
          })}
      </div>
      <footer className="mt-auto flex items-center justify-between pt-4 text-sm">
        <span className="text-slate-400">{faNum(Math.min(shown.length, rows.length))} از {faNum(rows.length)} تارگت</span>
        <Link href="/targets" className="inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:text-indigo-700">مشاهده همه تارگت‌ها<ArrowLeft size={15} /></Link>
      </footer>
    </section>
  );
}

/* ---------------------------------------------------------- system status */
const SYS: Record<SystemState, { text: string; cls: string; dot: string; stroke: string }> = {
  ok: { text: "همه چیز عالی است!", cls: "text-emerald-600", dot: "bg-emerald-400", stroke: "#1fb866" },
  degraded: { text: "برخی بخش‌ها آماده نیستند", cls: "text-amber-600", dot: "bg-amber-400", stroke: "#e9a30c" },
  down: { text: "ارتباط با سرویس قطع است", cls: "text-red-600", dot: "bg-red-400", stroke: "#ef4458" },
  loading: { text: "در حال بررسی…", cls: "text-slate-500", dot: "bg-slate-400", stroke: "#89a4b1" },
};
function SystemCard() {
  const state = useSystemState();
  const s = SYS[state];
  return (
    <section className="glass flex items-center justify-between gap-3 px-5 py-4">
      <h3 className="text-[15px] font-extrabold text-slate-900">وضعیت سیستم</h3>
      <p className={`flex items-center gap-2.5 text-[15px] font-bold ${s.cls}`}>{s.text}<span className={`h-2.5 w-2.5 rounded-full ${s.dot} ${state === "ok" ? "dot-live" : ""}`} /></p>
    </section>
  );
}

/* ----------------------------------------------------- recent notifications */
function noteVisual(n: AppNotification): { icon: LucideIcon; cls: string } {
  const x = `${n.Type} ${n.Title}`;
  if (/ناموفق|خطا|شکست|fail|error/i.test(x)) return { icon: TriangleAlert, cls: "bg-red-500/20 text-red-600" };
  if (/رزرو|موفق|بلیت|reserv|success|complet/i.test(x)) return { icon: CheckCheck, cls: "bg-emerald-500/20 text-emerald-600" };
  if (/کپچا|captcha/i.test(x)) return { icon: ShieldCheck, cls: "bg-sky-500/20 text-sky-600" };
  if (/ویرایش|بروز|edit|update/i.test(x)) return { icon: Pencil, cls: "bg-amber-500/20 text-amber-600" };
  return { icon: Bell, cls: "bg-indigo-500/20 text-indigo-600" };
}
function NotificationsCard({ notes, now }: { notes?: AppNotification[]; now: number }) {
  const recent = (notes ?? []).slice().sort((a, b) => new Date(b.CreatedAt).getTime() - new Date(a.CreatedAt).getTime()).slice(0, 3);
  return (
    <section className="glass p-5">
      <header className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2.5 text-[15px] font-extrabold text-slate-900"><Bell size={19} className="text-indigo-600" />اعلان‌های اخیر</h3>
        <Link href="/notifications" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700"><ArrowLeft size={13} />مشاهده همه</Link>
      </header>
      {!notes ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        : recent.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">هنوز اعلانی نداری.</p>
        : <ul className="divide-y divide-indigo-300/10">{recent.map((n) => { const v = noteVisual(n); return (
          <li key={n.ID} className="flex items-center gap-3 py-3">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${v.cls}`}><v.icon size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 truncate text-sm font-bold text-slate-900">{n.Title}{!n.IsRead && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />}</p>
              <p className="truncate text-xs text-slate-500">{n.Message}</p>
            </div>
            <span className="shrink-0 text-[11px] text-slate-400">{faAgo(n.CreatedAt, now)}</span>
          </li>); })}</ul>}
    </section>
  );
}

/* --------------------------------------------------------------- the page */
export function DashboardView() {
  const { data, isLoading } = useTargets();
  const { data: notes } = useNotifications();
  // Real numbers computed by the Go backend (/dashboard/stats); the client-side derivation is only a fallback for an older backend.
  const { data: srv } = useSWR("dashboard-stats", dashboardApi.stats, { refreshInterval: 15_000, shouldRetryOnError: false, keepPreviousData: true });
  const [modal, setModal] = useState<TargetModalState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id); }, []);

  const list = data ?? [];
  const local = useMemo(() => deriveStats(list, now), [list, now]);
  const loading = isLoading && !data;
  const v = srv?.stats;
  const success = v ? { pct: v.success_pct, scope: v.success_scope, series: v.success_series } : local.success;
  const tickets = v ? { count: v.tickets, deltaPct: v.tickets_delta_pct, series: v.tickets_series } : local.tickets;
  const system = srv?.scope === "system";
  const activeCount = v ? (system ? v.active_users : v.active_targets) : local.activeTargets.count;
  const activeSeries = v ? v.active_targets_series : local.activeTargets.series;
  const sec = (ms: number) => (ms < 1000 ? `${faNum(Math.round(ms))}ms` : `${(ms / 1000).toLocaleString("fa-IR", { maximumFractionDigits: 1 }).replace("٫", ".")}s`);

  return (
    <>
      <Hero />
      <div className={`rh-stats ${system ? "" : "rh-stats-3"}`}>
        <StatCard tone="cyan" icon={Users} label={system ? "کاربران فعال" : "تارگت‌های فعال"} value={faNum(activeCount)} series={activeSeries} loading={loading && !v} />
        {system && <StatCard tone="purple" icon={Clock} label="زمان پاسخگویی" value={v?.avg_response_ms == null ? "—" : sec(v.avg_response_ms)} series={v?.response_series_ms ?? []} />}
        <StatCard tone="blue" icon={Ticket} label="بلیت‌های رزرو شده" value={faNum(tickets.count)} delta={tickets.deltaPct} series={tickets.series} loading={loading && !v} />
        <StatCard tone="green" icon={CheckCheck} label={success.scope === "today" ? "موفقیت امروز" : "نرخ موفقیت"} value={success.pct == null ? "—" : `${faNum(success.pct)}٪`} series={success.series} loading={loading && !v} />
      </div>
      <div className="rh-grid">
        <aside className="flex min-w-0 flex-col gap-5">
          <SystemCard />
          <NotificationsCard notes={notes} now={now} />
        </aside>
        <TargetsCard list={list} loading={loading} onModal={setModal} />
      </div>
      {modal && <TargetFormModal state={modal} onClose={() => setModal(null)} />}
    </>
  );
}
