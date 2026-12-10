"use client";
import { useMemo, useState } from "react";
import { Bell, BellRing, CheckCheck, Inbox } from "lucide-react";
import { faDateTime, faNum } from "@/shared/lib/format";
import { btn2, card, EmptyState, ErrorState, notify, PageHeader, Pagination, Skeleton, Tabs } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";
import { markRead, useNotifications } from "@/features/notifications/hooks";

type F = "all" | "unread";

export function NotificationsView() {
  const { data, error, isLoading, mutate } = useNotifications();
  const [f, setF] = useState<F>("all");
  const list = data ?? [];
  const unread = useMemo(() => list.filter((n) => !n.IsRead), [list]);
  const shown = f === "unread" ? unread : list;
  const page = usePaged(shown, 8, f);
  const read = (ids: string[]) => notify.run(() => markRead(ids));

  return (
    <>
      <PageHeader title="اعلان‌ها" subtitle="آخرین رویدادهای تارگت‌های شما؛ به‌صورت خودکار بروزرسانی می‌شود">
        {unread.length > 0 && <button className={btn2 + " py-2.5"} onClick={() => read(unread.map((n) => n.ID)).then((ok) => ok && notify.success("همهٔ اعلان‌ها خوانده شد"))}><CheckCheck size={15} /> خواندن همه</button>}
      </PageHeader>
      <Tabs value={f} onChange={setF} tabs={[{ key: "all", label: "همه", count: list.length }, { key: "unread", label: "خوانده‌نشده", count: unread.length }]} />
      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState icon={f === "unread" ? <Inbox size={30} /> : <Bell size={30} />} title={f === "unread" ? "همه‌چیز خوانده شده ✨" : "اعلانی وجود ندارد"} hint="رویدادهای تارگت‌ها همین‌جا نمایش داده می‌شود." />
      ) : (
        <>
          <div className="space-y-3">{page.items.map((n) => (
            <article key={n.ID} className={`${card} flex animate-rise flex-wrap items-start justify-between gap-3 p-4 transition ${n.IsRead ? "" : "border-amber-300! bg-linear-to-l from-amber-50 to-transparent"}`}>
              <div className="flex min-w-0 flex-1 gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${n.IsRead ? "bg-slate-100 text-slate-400" : "bg-amber-100 text-amber-600"}`}>{n.IsRead ? <Bell size={18} /> : <BellRing size={18} />}</span>
                <div className="min-w-0 space-y-1"><div className="font-bold">{n.Title}</div><p className="text-sm leading-6 text-slate-600">{n.Message}</p><div className="text-xs text-slate-400">{faDateTime(n.CreatedAt)}</div></div>
              </div>
              {!n.IsRead && <button className={btn2} onClick={() => read([n.ID])}><CheckCheck size={14} /> خوانده شد</button>}
            </article>))}</div>
          <Pagination {...page} />
          {f === "all" && <p className="text-center text-xs text-slate-400">{faNum(list.length)} اعلان</p>}
        </>)}
    </>
  );
}
