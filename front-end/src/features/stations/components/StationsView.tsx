"use client";
import { useState } from "react";
import { MapPin, Search } from "lucide-react";
import { useStations } from "@/features/stations/hooks";
import { faNum } from "@/shared/lib/format";
import { card, EmptyState, ErrorState, inp, PageHeader, Pagination, Skeleton } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";

export function StationsView() {
  const { list, status, retry } = useStations(); const [q, setQ] = useState("");
  const shown = list.filter((s) => s.name.includes(q.trim()));
  const page = usePaged(shown, 24, q);
  return (
    <>
      <PageHeader title="ایستگاه‌ها" subtitle={status === "ready" ? `${faNum(list.length)} ایستگاه شناخته‌شده` : undefined} />
      {status === "error" ? <ErrorState message="دریافت لیست ایستگاه‌ها ناموفق بود." onRetry={retry} /> : (
        <>
          <div className="relative max-w-sm"><Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={inp + " ps-9"} placeholder="جستجوی ایستگاه…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {status === "loading" ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
            : shown.length === 0 ? <EmptyState icon={<MapPin size={30} />} title="ایستگاهی پیدا نشد" hint="عبارت دیگری را جستجو کن." />
            : <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {page.items.map((s) => <div key={s.raja_code} className={card + " flex items-center justify-between gap-2 px-4 py-3 text-sm transition hover:-translate-y-0.5 hover:shadow-lift"}><span className="flex items-center gap-2 font-semibold"><MapPin size={14} className="text-indigo-400" />{s.name}</span><span className="text-xs tabular-nums text-slate-400">{faNum(s.raja_code)}</span></div>)}
              </div>
              <Pagination {...page} />
            </>}
        </>)}
    </>
  );
}
