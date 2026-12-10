"use client";
import { useMemo } from "react";
import useSWR from "swr";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { passengers } from "@/features/passengers/api";
import { useTarget } from "@/features/targets/hooks";
import { faDate, faDateTime, faWindow, faNum } from "@/shared/lib/format";
import { Badge, btn, btn2, card, EmptyState, ErrorState, Modal, notify, Pagination, Skeleton, th, useConfirm } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";
import { useSavedPassengers, refreshSavedPassengers } from "@/features/passengers/hooks";
import { DEFAULT_PASSENGER, passengerFields, toFormValues, toPayload, validatePassenger } from "@/features/passengers/form";
import type { Passenger } from "@/features/passengers/types";
import { useState } from "react";

export function TargetDetailView() {
  const { id } = useParams<{ id: string }>();
  const { data: t, error: tErr, mutate: mutateTarget } = useTarget(id);
  const { data: list = [], error, isLoading, mutate } = useSWR(["passengers", id], () => passengers.list(id));
  const { data: saved = [] } = useSavedPassengers();
  const [modal, setModal] = useState<{ p?: Passenger } | null>(null);
  const confirm = useConfirm();
  const rows = useMemo(() => list, [list]);
  const page = usePaged(rows, 8);
  const edit = (p: Passenger) => passengers.get(id, p.ID).then((fresh) => setModal({ p: fresh })).catch(() => setModal({ p }));
  const complete = !!t && list.length === t.PassengerCount;
  const remove = async (p: Passenger) => {
    if (await confirm({ title: "حذف مسافر؟", message: `مسافر با کد ملی ${p.NationalID} از این تارگت حذف می‌شود.`, confirmLabel: "حذف", danger: true }))
      notify.run(async () => { await passengers.remove(id, p.ID); await Promise.all([mutate(), mutateTarget()]); }, "مسافر حذف شد");
  };

  return (
    <>
      <Link href="/targets" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-900"><ArrowRight size={16} /> بازگشت به تارگت‌ها</Link>
      {tErr ? <ErrorState message={tErr.message} /> : !t ? <Skeleton className="h-24" /> : (
        <div className={`${card} space-y-3 p-5`}>
          <div className="flex flex-wrap items-center gap-3"><h1 className="flex items-center gap-2 text-2xl font-extrabold sm:text-3xl">{t.OriginName}<ArrowLeft className="text-indigo-400" />{t.DestinationName}</h1><Badge status={t.Status} /></div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <span>{faWindow(t.SearchFrom, t.SearchTo)}</span>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${complete ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-orange-50 text-orange-700 ring-orange-200"}`}>{faNum(list.length)} از {faNum(t.PassengerCount)} مسافر</span>
          </div>
        </div>)}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold">مسافران</h2>
        <button className={btn} onClick={() => setModal({})}><Plus size={16} /> افزودن مسافر</button>
      </div>
      {error ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading ? <Skeleton className="h-40" /> : list.length === 0 ? (
        <EmptyState icon={<UsersRound size={30} />} title="هنوز مسافری ثبت نشده" hint="برای شکار بلیت، مسافران را اضافه کن 🧳" />
      ) : (
        <>
          <div className={card + " overflow-x-auto"}>
            <table className="w-full min-w-105 text-start text-sm">
              <thead className="bg-slate-50/80"><tr>{["کد ملی / گذرنامه", "تاریخ تولد", ""].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
              <tbody>{page.items.map((p) => (
                <tr key={p.ID} className="border-t border-slate-100 transition hover:bg-slate-50/60">
                  <td className="px-4 py-3.5 tabular-nums">{p.NationalID.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d])}{p.IsForeign && <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs">اتباع</span>}</td><td>{faDate(p.BirthDate)}</td>
                  <td className="space-x-2 space-x-reverse px-4 py-3.5 text-end">
                    <button className={btn2} onClick={() => edit(p)}><Pencil size={13} />ویرایش</button>
                    <button className={btn2 + " mr-2 text-red-600! border-red-200! hover:bg-red-50! "} onClick={() => remove(p)}><Trash2 size={13} />حذف</button>
                  </td>
                </tr>))}</tbody>
            </table>
          </div>
          <Pagination {...page} />
        </>)}
      {modal && <Modal title={modal.p ? "ویرایش مسافر" : "مسافر جدید"} fields={passengerFields(saved)} validate={validatePassenger}
        initial={modal.p ? toFormValues(modal.p) : DEFAULT_PASSENGER}
        onSubmit={async (v) => { const b = toPayload(v); await (modal.p ? passengers.update(id, modal.p.ID, b) : passengers.create(id, b)); await Promise.all([mutate(), mutateTarget()]); void refreshSavedPassengers(); notify.success(modal.p ? "مسافر بروزرسانی شد" : "مسافر اضافه شد"); }}
        onClose={() => setModal(null)} />}
    </>
  );
}
