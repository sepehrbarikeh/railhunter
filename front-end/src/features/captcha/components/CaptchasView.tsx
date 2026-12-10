"use client";
import useSWR from "swr";
import { ShieldCheck, ShieldQuestion } from "lucide-react";
import { captchas } from "@/features/captcha/api";
import { faAgo, faNum } from "@/shared/lib/format";
import { btn, card, EmptyState, ErrorState, PageHeader, Skeleton } from "@/shared/ui";

export const CAPTCHA_OPEN_EVENT = "rh:captcha-open";

export function CaptchasView() {
  const { data, error, isLoading, mutate } = useSWR("captchas", captchas.pending, { refreshInterval: 3000, shouldRetryOnError: false });
  const list = data ?? [];
  return (
    <>
      <PageHeader title="کپچاها" subtitle="وقتی بلیت پیدا شود، رجا یک کپچای تصویری می‌خواهد؛ همین‌جا آن را حل کن تا رزرو ادامه پیدا کند." />
      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading && !data ? <Skeleton className="h-28" />
        : list.length === 0 ? <EmptyState icon={<ShieldCheck size={30} />} title="کپچای در انتظاری وجود ندارد" hint="هر وقت رزروی به کپچا نیاز داشته باشد، خودکار اینجا و در یک پنجرهٔ شناور نمایش داده می‌شود." />
        : <div className="space-y-3">{list.map((c) => (
          <article key={c.target_id} className={`${card} flex animate-rise flex-wrap items-center justify-between gap-4 p-5`}>
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200"><ShieldQuestion size={24} /></span>
              <div><p className="text-lg font-extrabold text-slate-900">{c.origin_name} ← {c.destination_name}</p><p className="text-sm text-slate-500">منتظر حل کپچا از {faAgo(c.since)}</p></div>
            </div>
            <button className={btn} onClick={() => window.dispatchEvent(new CustomEvent(CAPTCHA_OPEN_EVENT, { detail: c.target_id }))}>حل کپچا</button>
          </article>))}
          <p className="text-center text-xs text-slate-400">{faNum(list.length)} مورد در انتظار</p></div>}
    </>
  );
}
