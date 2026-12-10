"use client";
import { faNum } from "@/shared/lib/format";

export type Tab<K extends string> = { key: K; label: string; icon?: React.ReactNode; count?: number };

/** Segmented tab bar. */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: Tab<K>[]; value: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" className="inline-flex w-full gap-1 rounded-2xl border border-indigo-300/15 bg-slate-100 p-1 sm:w-auto">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <button key={t.key} role="tab" aria-selected={on} onClick={() => onChange(t.key)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-none ${on ? "bg-linear-to-l from-[#0d8a99] to-[#14a6ba] text-[#fff] shadow-[0_6px_18px_-6px_rgb(15_155_191/.8)]" : "text-slate-500 hover:text-slate-800"}`}>
            {t.icon}{t.label}
            {t.count !== undefined && <span className={`rounded-full px-2 py-0.5 text-xs ${on ? "bg-white/25 text-[#fff]" : "bg-slate-200 text-slate-600"}`}>{faNum(t.count)}</span>}
          </button>);
      })}
    </div>
  );
}
