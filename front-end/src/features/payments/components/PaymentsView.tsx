"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CreditCard, Receipt, TimerOff, Wallet } from "lucide-react";
import { useTargets } from "@/features/targets/hooks";
import { openPayment } from "@/features/targets/payment";
import { paymentOpen } from "@/features/targets/history";
import type { Target } from "@/features/targets/types";
import { faDateTime, faNum } from "@/shared/lib/format";
import { Badge, card, EmptyState, ErrorState, PageHeader, Skeleton } from "@/shared/ui";

const mmss = (ms: number) => { const m = Math.floor(Math.max(0, ms) / 60000), s = Math.floor((Math.max(0, ms) % 60000) / 1000); return `${faNum(m)}:${s.toLocaleString("fa-IR", { minimumIntegerDigits: 2 })}`; };

export function PaymentsView() {
  const { data, error, isLoading, mutate } = useTargets();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  const { pending, lapsed, paid } = useMemo(() => {
    const all = data ?? [];
    const res = all.filter((t) => t.Status === "RESERVED");
    return {
      pending: res.filter((t) => paymentOpen(t, now)),
      lapsed: res.filter((t) => !paymentOpen(t, now) && !!t.PaymentURL),
      paid: all.filter((t) => t.Status === "COMPLETED").sort((a, b) => new Date(b.UpdatedAt ?? b.SearchFrom).getTime() - new Date(a.UpdatedAt ?? a.SearchFrom).getTime()),
    };
  }, [data, now]);

  const row = (t: Target, right: React.ReactNode) => (
    <article key={t.ID} className={`${card} flex animate-rise flex-wrap items-center justify-between gap-4 p-5`}>
      <div className="min-w-0 space-y-1">
        <Link href={`/targets/${t.ID}`} className="text-lg font-extrabold text-slate-900 hover:text-indigo-700">{t.OriginName} ← {t.DestinationName}</Link>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
          <span>{faNum(t.PassengerCount)} مسافر</span>
          {t.MaxPrice > 0 && <span className="flex items-center gap-1.5"><Wallet size={14} />تا {faNum(t.MaxPrice)} ریال</span>}
          <span>از {faDateTime(t.SearchFrom)}</span>
        </p>
      </div>
      <div className="flex items-center gap-3">{right}</div>
    </article>);

  return (
    <>
      <PageHeader title="پرداخت‌ها" subtitle="بلیت‌های رزرو شده‌ای که منتظر پرداخت هستند و سفرهای پرداخت‌شده" />
      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading && !data ? <Skeleton className="h-28" />
        : pending.length + lapsed.length + paid.length === 0 ? <EmptyState icon={<Receipt size={30} />} title="هنوز پرداختی وجود ندارد" hint="بعد از رزرو موفق یک تارگت، لینک پرداخت همین‌جا ظاهر می‌شود." />
        : <>
          {pending.length > 0 && <section className="space-y-3"><h2 className="text-lg font-extrabold text-slate-900">منتظر پرداخت</h2>{pending.map((t) => row(t, <>
            <span className={`text-xl font-black tabular-nums ${new Date(t.PaymentExpiresAt!).getTime() - now < 120_000 ? "text-red-600" : "text-emerald-600"}`}>{mmss(new Date(t.PaymentExpiresAt!).getTime() - now)}</span>
            {t.PaymentURL ? <button className="rh-cta h-11 px-5 text-sm" onClick={() => openPayment(t.ID)}><CreditCard size={18} />پرداخت</button> : <span className="text-sm text-slate-500">در حال آماده‌سازی لینک…</span>}</>))}</section>}
          {lapsed.length > 0 && <section className="space-y-3"><h2 className="text-lg font-extrabold text-slate-900">مهلت تمام‌شده</h2>{lapsed.map((t) => row(t, <span className="inline-flex items-center gap-2 text-sm font-bold text-red-600"><TimerOff size={17} />مهلت ۱۰ دقیقه‌ای تمام شد</span>))}</section>}
          {paid.length > 0 && <section className="space-y-3"><h2 className="text-lg font-extrabold text-slate-900">پرداخت‌شده</h2>{paid.map((t) => row(t, <Badge status="COMPLETED" />))}</section>}
        </>}
    </>
  );
}
