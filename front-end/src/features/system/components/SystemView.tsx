"use client";
import { useState } from "react";
import useSWR from "swr";
import { RefreshCw } from "lucide-react";
import { health, metricsText, ready } from "@/features/system/api";
import { btn2, card, inp, PageHeader } from "@/shared/ui";

const opt = { refreshInterval: 15_000, shouldRetryOnError: false } as const;
export function SystemView() {
  const { data: h, error: hE, mutate: mh, isValidating: v1 } = useSWR("sys-health", health, opt);
  const { data: r, error: rE, mutate: mr, isValidating: v2 } = useSWR("sys-ready", ready, opt);
  const { data: m = "", error: mE, mutate: mm, isValidating: v3 } = useSWR("sys-metrics", metricsText, opt);
  const [q, setQ] = useState("");
  const refresh = () => { mh(); mr(); mm(); };
  const hs = hE ? "down" : h?.status ?? "", rs = rE ? "not_ready" : r?.status ?? "";
  const lines = m.split("\n").filter((l) => l && !l.startsWith("#") && l.toLowerCase().includes(q.toLowerCase()));
  const tile = (t: string, d: string, ok: string) => (
    <div className={card + " p-5"}><div className="flex items-center gap-2 text-sm text-slate-500"><span className={`h-2.5 w-2.5 rounded-full ${!d ? "bg-slate-300" : d === ok ? "bg-emerald-500" : "bg-red-500"}`} />{t}</div>
      <div dir="ltr" className={`mt-1 text-start text-2xl font-extrabold ${d === ok ? "text-emerald-600" : d ? "text-red-600" : "text-slate-300"}`}>{d || "…"}</div></div>);
  return (
    <>
      <PageHeader title="وضعیت سرویس" subtitle="health، ready و metrics؛ هر ۱۵ ثانیه خودکار بروزرسانی می‌شود"><button className={btn2 + " py-2.5"} onClick={refresh}><RefreshCw size={14} className={v1 || v2 || v3 ? "animate-spin" : ""} /> بروزرسانی</button></PageHeader>
      <div className="grid gap-4 sm:grid-cols-2">{tile("زنده بودن سرویس (health)", hs, "ok")}{tile("آمادگی سرویس (ready)", rs, "ready")}</div>
      <section className={card + " space-y-3 p-5"}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-extrabold">متریک‌ها</h2><input className={inp + " sm:max-w-xs"} placeholder="فیلتر…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {mE ? <p className="text-sm text-slate-500">{mE.message}</p> : <pre dir="ltr" className="max-h-96 overflow-auto rounded-xl border border-indigo-300/15 bg-slate-50 p-4 text-start text-xs leading-relaxed text-emerald-300">{lines.join("\n") || "—"}</pre>}
      </section>
    </>
  );
}
