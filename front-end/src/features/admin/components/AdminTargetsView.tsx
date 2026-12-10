"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, Pause, Play, Pencil, Ticket, Trash2 } from "lucide-react";
import { targets } from "@/features/targets/api";
import { useAdminTargets } from "@/features/admin/hooks";
import { useUsers } from "@/features/admin/hooks";
import { useCompanies } from "@/features/companies/hooks";
import { useStations } from "@/features/stations/hooks";
import { targetFields, toFormValues, toPayload, validateTarget } from "@/features/targets/form";
import type { Target } from "@/features/targets/types";
import { faDateTime, faWindow, faNum } from "@/shared/lib/format";
import { Badge, btn2, card, EmptyState, ErrorState, inp, Modal, notify, PageHeader, Pagination, Skeleton, th, useConfirm } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";

/** Admin: the targets of every user. Each row opens the normal target page (the API lets an admin manage any target). */
export function AdminTargetsView() {
  const params = useSearchParams();
  const [userId, setUserId] = useState(params.get("user") ?? "");
  const { data, error, isLoading, mutate } = useAdminTargets();
  const { data: users = [] } = useUsers();
  const { data: companies = [] } = useCompanies();
  const stations = useStations();
  const [editing, setEditing] = useState<Target | null>(null);
  const confirm = useConfirm();
  const rows = useMemo(() => (data ?? []).filter((r) => !userId || r.user?.id === userId), [data, userId]);
  const page = usePaged(rows, 10);
  const owner = (u: { first_name: string; last_name: string; phone: string } | null) => (u ? `${u.first_name} ${u.last_name}`.trim() || u.phone : "—");

  const toggle = (id: string, active: boolean) =>
    notify.run(async () => { await (active ? targets.pause(id) : targets.resume(id)); await mutate(); }, active ? "تارگت متوقف شد" : "تارگت فعال شد");
  const remove = async (id: string, label: string) => {
    if (await confirm({ title: "حذف تارگت؟", message: `تارگت ${label} حذف می‌شود.`, confirmLabel: "حذف", danger: true }))
      notify.run(async () => { await targets.remove(id); await mutate(); }, "تارگت حذف شد");
  };

  return (
    <>
      <PageHeader title="تارگت‌های کاربران" subtitle="مشاهده و مدیریت تارگت‌های همه‌ی کاربران">
        <select className={inp + " w-56"} value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="فیلتر کاربر">
          <option value="">همه‌ی کاربران</option>
          {users.map((u) => <option key={u.id} value={u.id}>{`${u.first_name} ${u.last_name}`.trim() || u.phone} — {u.phone}</option>)}
        </select>
      </PageHeader>
      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading ? <Skeleton className="h-56" /> : !rows.length ? <EmptyState icon={<Ticket size={30} />} title="تارگتی وجود ندارد" /> : (
        <>
          <div className={card + " overflow-x-auto"}><table className="w-full min-w-180 text-sm">
            <thead className="bg-slate-50/80"><tr>{["کاربر", "مسیر", "بازه‌ی جستجو", "مسافر", "وضعیت", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{page.items.map(({ target: t, user }) => (
              <tr key={t.ID} className="border-t border-slate-100 transition hover:bg-slate-50/60">
                <td className="px-4 py-3.5"><div className="font-semibold">{owner(user)}</div><div className="text-xs text-slate-400" dir="rtl">{user?.phone}</div></td>
                <td className="px-4 py-3.5 font-semibold"><span className="inline-flex items-center gap-1.5">{t.OriginName}<ArrowLeft size={14} className="text-indigo-400" />{t.DestinationName}</span></td>
                <td className="px-4 py-3.5 text-xs text-slate-500">{faWindow(t.SearchFrom, t.SearchTo)}</td>
                <td className="px-4 py-3.5">{faNum(t.PassengerCount)}</td>
                <td className="px-4 py-3.5"><Badge status={t.Status} /></td>
                <td className="px-4 py-3.5"><div className="flex justify-end gap-2">
                  <Link href={`/targets/${t.ID}`} className={btn2}><Eye size={14} /> جزئیات</Link>
                  <button className={btn2} onClick={() => setEditing(t)}><Pencil size={14} /> ویرایش</button>
                  {t.Status === "ACTIVE" && <button className={btn2} onClick={() => toggle(t.ID, true)}><Pause size={14} /> توقف</button>}
                  {t.Status === "STOPPED" && <button className={btn2} onClick={() => toggle(t.ID, false)}><Play size={14} /> فعال‌سازی</button>}
                  <button className={btn2 + " text-red-600! border-red-200! hover:bg-red-50!"} onClick={() => remove(t.ID, `${t.OriginName} ← ${t.DestinationName}`)}><Trash2 size={14} /></button>
                </div></td></tr>))}</tbody>
          </table></div>
          <Pagination {...page} />
        </>)}
      {editing && <Modal title="ویرایش تارگت کاربر" fields={targetFields(companies, stations, false, editing.Status === "SCHEDULED")} validate={validateTarget}
        initial={toFormValues(editing)}
        onSubmit={async (v) => { await targets.update(editing.ID, toPayload(v)); await mutate(); setEditing(null); notify.success("تارگت کاربر بروزرسانی شد"); }}
        onClose={() => setEditing(null)} />}
    </>
  );
}
