"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarDays, CreditCard, History, Plus, Repeat2, Search, Ticket, Trash2, UsersRound, Wallet, Loader2, Pause, Play, Pencil, TimerOff, Clock } from "lucide-react";
import { targets } from "@/features/targets/api";
import { faDateTime, faWindow, faNum } from "@/shared/lib/format";
import { WAGON_OPTIONS } from "@/features/targets/constants";
import { Badge, btn, btn2, card, EmptyState, ErrorState, inp, Modal, notify, PageHeader, Pagination, Skeleton, Tabs, useConfirm } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";
import { useStations } from "@/features/stations/hooks";
import { useCompanies } from "@/features/companies/hooks";
import { refreshTargets, useTargets } from "@/features/targets/hooks";
import { HISTORY_KIND_LABEL, historyKind, isHistory, paymentOpen } from "@/features/targets/history";
import { openPayment } from "@/features/targets/payment";
import { TargetFormModal } from "@/features/targets/components/TargetFormModal";
import type { Target, TargetStatus } from "@/features/targets/types";

type TabKey = "current" | "history";
type HistFilter = "ALL" | Extract<TargetStatus, "COMPLETED" | "FAILED" | "RESERVED"> | "EXPIRED";
const HIST_FILTERS: [HistFilter, string][] = [["ALL", "همه"], ["COMPLETED", "تکمیل شده"], ["FAILED", "ناموفق"], ["RESERVED", "رزرو شده"], ["EXPIRED", "پایان‌یافته"]];
const PAGE = 6;

const Route = ({ t, big }: { t: Target; big?: boolean }) => (
  <div className={`flex flex-wrap items-center gap-2 font-extrabold ${big ? "text-lg" : "text-base"}`}>{t.OriginName}<ArrowLeft size={18} className="text-indigo-400" />{t.DestinationName}</div>
);
const Meta = ({ t }: { t: Target }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-slate-500">
    <span className="flex items-center gap-1.5"><CalendarDays size={15} className="text-slate-400" />{faWindow(t.SearchFrom, t.SearchTo)}</span>
    <span className="flex items-center gap-1.5"><UsersRound size={15} className="text-slate-400" />{faNum(t.PassengerCount)} مسافر</span>
    {t.Status === "SCHEDULED" && t.StartAt && <span className="flex items-center gap-1.5 font-semibold text-amber-600"><Clock size={15} />شروع شکار: {faDateTime(t.StartAt)}</span>}
    {t.MaxPrice > 0 && <span className="flex items-center gap-1.5"><Wallet size={15} className="text-slate-400" />تا {faNum(t.MaxPrice)} ریال</span>}
  </div>
);
const Wagons = ({ t }: { t: Target }) => !!t.WagonTypes?.length ? (
  <div className="flex flex-wrap gap-1.5">{t.WagonTypes.map((w) => <span key={w} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{WAGON_OPTIONS.find((o) => o.value === w)?.label ?? w}</span>)}</div>) : null;

const WINDOW_MS = 10 * 60_000;

/** Countdown ring: progress = time left of the ten-minute payment window. */
function Ring({ frac, tone, children }: { frac: number; tone: string; children: React.ReactNode }) {
  const R = 44, C = 2 * Math.PI * R;
  return (
    <div className="relative grid h-28 w-28 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={R} fill="none" strokeWidth="7" className="stroke-slate-100" />
        <circle cx="50" cy="50" r={R} fill="none" strokeWidth="7" strokeLinecap="round" className={`${tone} transition-[stroke-dashoffset] duration-1000 ease-linear`} strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, frac)))} />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

/**
 * Reserved target: a "ticket" — dark route header, perforated divider, then the payment panel
 * with a live countdown ring. Owns a 1s clock so only this card re-renders every second.
 */
function ReservedCard({ t, onEdit, onRemove }: { t: Target; onEdit: () => void; onRemove: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const left = t.PaymentExpiresAt ? new Date(t.PaymentExpiresAt).getTime() - now : 0;
  const live = !!t.PaymentURL && paymentOpen(t, now);
  const expired = !!t.PaymentURL && !live;
  const urgent = live && left < 120_000;
  const mm = Math.floor(Math.max(0, left) / 60000), ss = Math.floor((Math.max(0, left) % 60000) / 1000);
  const tone = urgent ? "stroke-red-500" : "stroke-emerald-500";
  return (
    <article className="animate-rise overflow-hidden glass overflow-hidden border-emerald-200! md:col-span-2">
      <div className="relative overflow-hidden bg-linear-to-l from-[#0d8a99] via-[#12a0b4] to-[#2bb5c4] p-5 text-[#fff]">
        <div className="pointer-events-none absolute -inset-s-10 -top-16 h-44 w-44 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold text-[#fff] ring-1 ring-inset ring-white/40"><Ticket size={13} />بلیت رزرو شد</span>
            <div className="flex flex-wrap items-center gap-2.5 text-2xl font-extrabold">{t.OriginName}<ArrowLeft size={20} />{t.DestinationName}</div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-[#e3f6f8]">
            <span className="flex items-center gap-1.5"><UsersRound size={15} />{faNum(t.PassengerCount)} مسافر</span>
            {t.MaxPrice > 0 && <span className="flex items-center gap-1.5"><Wallet size={15} />تا {faNum(t.MaxPrice)} ریال</span>}
          </div>
        </div>
        <p className="relative mt-3 flex items-center gap-1.5 text-[13px] text-[#e3f6f8]"><CalendarDays size={15} />{faWindow(t.SearchFrom, t.SearchTo)}</p>
      </div>

      <div className="border-t-2 border-dashed border-emerald-200/80" />

      <div className="flex flex-wrap items-center gap-5 p-5">
        {live ? (
          <Ring frac={left / WINDOW_MS} tone={tone}>
            <div className={`text-2xl font-extrabold tabular-nums ${urgent ? "text-red-600" : "text-slate-900"}`}>{faNum(mm)}:{ss.toLocaleString("fa-IR", { minimumIntegerDigits: 2 })}</div>
            <div className="text-[11px] text-slate-400">باقی‌مانده</div>
          </Ring>
        ) : (
          <div className={`grid h-28 w-28 shrink-0 place-items-center rounded-full ${expired ? "bg-red-50 text-red-500" : "bg-emerald-50 text-emerald-600"}`}>
            {expired ? <TimerOff size={34} /> : <Loader2 size={34} className="animate-spin" />}
          </div>)}
        <div className="min-w-55 flex-1 space-y-3">
          {live ? <>
            <div>
              <h3 className="text-lg font-extrabold">{urgent ? "کمتر از ۲ دقیقه مانده!" : "پرداخت را تکمیل کن"}</h3>
              <p className="mt-0.5 text-sm text-slate-500">تا پایان مهلت ۱۰ دقیقه‌ای، بلیت به نام تو نگه داشته می‌شود.</p>
            </div>
            <button type="button" onClick={() => openPayment(t.ID)} className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold text-[#fff] shadow-lg transition active:scale-[.98] sm:w-auto sm:min-w-64 ${urgent ? "animate-pulse bg-linear-to-l from-red-600 to-orange-500 shadow-red-500/25" : "bg-linear-to-l from-emerald-600 to-teal-500 shadow-emerald-500/25 hover:brightness-110"}`}>
              <CreditCard size={20} />پرداخت</button>
          </> : expired ? (
            <div><h3 className="text-lg font-extrabold text-red-600">مهلت پرداخت تمام شد</h3><p className="mt-0.5 text-sm text-slate-500">مهلت ۱۰ دقیقه‌ای رزرو به پایان رسید. این تارگت به‌زودی به تاریخچه می‌رود.</p></div>
          ) : (
            <div><h3 className="text-lg font-extrabold">در حال آماده‌سازی لینک پرداخت…</h3><p className="mt-0.5 text-sm text-slate-500">چند لحظه صبر کن؛ دکمهٔ پرداخت خودکار ظاهر می‌شود.</p></div>)}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-indigo-300/10 bg-slate-50 px-5 py-3">
        <Link href={`/targets/${t.ID}`} className={btn2}><UsersRound size={14} />مسافران</Link>
        <button className={btn2} onClick={onEdit}><Pencil size={14} />ویرایش</button>
        <button className={btn2 + " ms-auto text-red-600! border-red-200! hover:bg-red-50!"} onClick={onRemove}><Trash2 size={14} />حذف</button>
      </div>
    </article>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return <div className={`${card} flex flex-col justify-between gap-1 px-4 py-3 sm:flex-row sm:items-center`}><span className="text-xs text-slate-500 sm:text-sm">{label}</span><span className={`text-2xl font-extrabold tabular-nums ${tone}`}>{faNum(value)}</span></div>;
}

export function TargetsView() {
  const { data, error, isLoading, mutate } = useTargets();
  const { data: cos = [] } = useCompanies();
  const sts = useStations();
  const confirm = useConfirm();
  const [modal, setModal] = useState<{ t?: Target; seed?: Target } | null>(null);
  const [tab, setTab] = useState<TabKey>("current");
  // the dashboard CTA links here with ?new=1
  const router = useRouter(); const params = useSearchParams();
  useEffect(() => { if (params.get("new") === "1") { setModal({}); router.replace("/targets"); } }, [params, router]);
  const [q, setQ] = useState(""); const [hf, setHf] = useState<HistFilter>("ALL");
  // classification clock: slow tick is enough (windows end on minute scale)
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(id); }, []);

  const all = data ?? [];
  const { current, history } = useMemo(() => {
    const cur: Target[] = [], his: Target[] = [];
    all.forEach((t) => (isHistory(t, now) ? his : cur).push(t));
    const byNewest = (a: Target, b: Target) => new Date(b.SearchFrom).getTime() - new Date(a.SearchFrom).getTime();
    return { current: cur.sort((a, b) => (a.Status === "RESERVED" ? -1 : 0) - (b.Status === "RESERVED" ? -1 : 0) || byNewest(a, b)), history: his.sort(byNewest) };
  }, [all, now]);

  const filteredHistory = useMemo(() => history.filter((t) => {
    if (hf !== "ALL" && historyKind(t) !== hf) return false;
    const s = q.trim();
    return !s || `${t.OriginName} ${t.DestinationName}`.includes(s);
  }), [history, hf, q]);

  const curPage = usePaged(current, PAGE);
  const hisPage = usePaged(filteredHistory, PAGE, `${hf}|${q}`);

  const act = (fn: () => Promise<unknown>, ok: string) => notify.run(async () => { await fn(); await mutate(); }, ok);
  const remove = async (t: Target) => {
    if (await confirm({ title: "حذف تارگت؟", message: `تارگت «${t.OriginName} ← ${t.DestinationName}» و مسافران آن برای همیشه حذف می‌شود.`, confirmLabel: "حذف", danger: true }))
      act(() => targets.remove(t.ID), "تارگت حذف شد");
  };
  const toggle = (t: Target) => t.Status === "ACTIVE" ? act(() => targets.pause(t.ID), "تارگت متوقف شد") : act(() => targets.resume(t.ID), "تارگت از سر گرفته شد");

  const counts = { active: all.filter((t) => t.Status === "ACTIVE" && !isHistory(t, now)).length, reserved: all.filter((t) => t.Status === "RESERVED" && !isHistory(t, now)).length, done: all.filter((t) => t.Status === "COMPLETED").length };

  return (
    <>
      <PageHeader title="تارگت‌ها" subtitle="سفرهایی که برایشان بلیت شکار می‌کنیم">
        <button className={btn} onClick={() => setModal({})}><Plus size={16} /> تارگت جدید</button>
      </PageHeader>

      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading && !data ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="در حال شکار" value={counts.active} tone="text-emerald-600" />
            <Stat label="منتظر پرداخت" value={counts.reserved} tone="text-sky-600" />
            <Stat label="تکمیل‌شده" value={counts.done} tone="text-violet-600" />
          </div>

          <Tabs value={tab} onChange={setTab} tabs={[
            { key: "current", label: "جاری", icon: <Ticket size={16} />, count: current.length },
            { key: "history", label: "تاریخچه", icon: <History size={16} />, count: history.length },
          ]} />

          {tab === "current" ? (
            current.length === 0 ? (
              <EmptyState icon={<Ticket size={30} />} title="تارگت جاری نداری" hint="اولین سفرت را بساز تا شکار بلیت شروع شود 🚆"
                action={<button className={btn} onClick={() => setModal({})}><Plus size={16} /> ساخت تارگت</button>} />
            ) : (
              <>
                <div className="grid items-start gap-4 md:grid-cols-2">
                  {curPage.items.map((t) => t.Status === "RESERVED" ? <ReservedCard key={t.ID} t={t} onEdit={() => setModal({ t })} onRemove={() => remove(t)} /> : (
                    <article key={t.ID} className={`${card} animate-rise space-y-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift`}>
                      <div className="flex items-start justify-between gap-2"><Route t={t} big /><Badge status={t.Status} /></div>
                      <Meta t={t} /><Wagons t={t} />
                      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                        <Link href={`/targets/${t.ID}`} className={btn2}><UsersRound size={14} />مسافران</Link>
                        <button className={btn2} onClick={() => setModal({ t })}><Pencil size={14} />ویرایش</button>
                        {(t.Status === "ACTIVE" || t.Status === "STOPPED" || t.Status === "SCHEDULED") && <button className={btn2} onClick={() => toggle(t)}>{t.Status === "ACTIVE" ? <><Pause size={14} />توقف</> : t.Status === "SCHEDULED" ? <><Play size={14} />شروع الان</> : <><Play size={14} />ازسرگیری</>}</button>}
                        <button className={btn2 + " ms-auto text-red-600! border-red-200! hover:bg-red-50!"} onClick={() => remove(t)}><Trash2 size={14} />حذف</button>
                      </div>
                    </article>))}
                </div>
                <Pagination {...curPage} />
              </>)
          ) : (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:max-w-xs">
                  <Search size={16} className="pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input className={inp + " ps-9"} placeholder="جستجوی مبدأ یا مقصد…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {HIST_FILTERS.map(([k, l]) => (
                    <button key={k} onClick={() => setHf(k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${hf === k ? "border-indigo-400/70 bg-indigo-500/30 text-slate-900" : "border-indigo-300/20 bg-white text-slate-600 hover:bg-slate-100"}`}>{l}</button>))}
                </div>
              </div>
              {history.length === 0 ? <EmptyState icon={<History size={30} />} title="هنوز تاریخچه‌ای نداری" hint="تارگت‌های تمام‌شده، ناموفق یا پایان‌یافته اینجا جمع می‌شوند." />
                : filteredHistory.length === 0 ? <EmptyState icon={<Search size={30} />} title="موردی پیدا نشد" hint="فیلتر یا عبارت جستجو را تغییر بده." />
                : (
                  <>
                    <ol className="relative space-y-3 before:absolute before:inset-y-3 before:inset-s-4.75 before:w-px before:bg-slate-200 max-sm:before:hidden">
                      {hisPage.items.map((t) => (
                        <li key={t.ID} className="relative animate-rise sm:ps-12">
                          <span className={`absolute inset-s-2.5 top-6 hidden h-4 w-4 rounded-full border-4 border-white sm:block ${{ COMPLETED: "bg-violet-500", FAILED: "bg-red-500", RESERVED: "bg-sky-500" }[t.Status as string] ?? "bg-slate-400"}`} />
                          <article className={`${card} space-y-3 p-4 transition hover:shadow-lift`}>
                            <div className="flex flex-wrap items-start justify-between gap-2"><Route t={t} /><div className="flex items-center gap-2"><span className="text-xs text-slate-400">{HISTORY_KIND_LABEL[historyKind(t)]}</span><Badge status={t.Status} /></div></div>
                            <Meta t={t} /><Wagons t={t} />
                            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                              <Link href={`/targets/${t.ID}`} className={btn2}><UsersRound size={14} />مسافران</Link>
                              <button className={btn2} onClick={() => setModal({ seed: t })}><Repeat2 size={14} />ساخت دوباره</button>
                              <button className={btn2 + " ms-auto text-red-600! border-red-200! hover:bg-red-50!"} onClick={() => remove(t)}><Trash2 size={14} />حذف</button>
                            </div>
                          </article>
                        </li>))}
                    </ol>
                    <Pagination {...hisPage} />
                  </>)}
            </section>
          )}
        </>)}

      {modal && <TargetFormModal state={modal} onClose={() => setModal(null)} />}
    </>
  );
}
