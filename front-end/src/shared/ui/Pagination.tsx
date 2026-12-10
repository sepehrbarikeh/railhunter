"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { faNum } from "@/shared/lib/format";

export type Paged<T> = { items: T[]; page: number; pageCount: number; total: number; setPage: (p: number) => void; from: number; to: number };

export function Pagination({ page, pageCount, total, from, to, setPage }: Omit<Paged<unknown>, "items">) {
  if (pageCount <= 1) return null;
  // compact page list: 1 … p-1 p p+1 … N
  const set = new Set([1, pageCount, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pageCount));
  const nums = [...set].sort((a, b) => a - b);
  const cell = "grid h-9 min-w-9 place-items-center rounded-xl px-2 text-sm font-semibold transition";
  return (
    <nav aria-label="صفحه‌بندی" className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p className="text-xs text-slate-500">{faNum(from)}–{faNum(to)} از {faNum(total)}</p>
      <div className="flex items-center gap-1">
        {/* RTL: "next" points left */}
        <button aria-label="صفحهٔ قبل" disabled={page <= 1} onClick={() => setPage(page - 1)} className={`${cell} border border-indigo-300/20 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40`}><ChevronRight size={16} /></button>
        {nums.map((p, i) => (
          <span key={p} className="flex items-center gap-1">
            {i > 0 && p - nums[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
            <button onClick={() => setPage(p)} aria-current={p === page ? "page" : undefined}
              className={`${cell} ${p === page ? "bg-linear-to-l from-[#0d8a99] to-[#14a6ba] text-[#fff] shadow-[0_6px_18px_-6px_rgb(15_155_191/.8)]" : "border border-indigo-300/20 bg-white text-slate-600 hover:bg-slate-100"}`}>{faNum(p)}</button>
          </span>))}
        <button aria-label="صفحهٔ بعد" disabled={page >= pageCount} onClick={() => setPage(page + 1)} className={`${cell} border border-indigo-300/20 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40`}><ChevronLeft size={16} /></button>
      </div>
    </nav>
  );
}
