"use client";
import { useState } from "react";
import { Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { savedPassengers } from "@/features/passengers/api";
import { refreshSavedPassengers, useSavedPassengers } from "@/features/passengers/hooks";
import { DEFAULT_PASSENGER, passengerFields, toPayload, validatePassenger } from "@/features/passengers/form";
import type { SavedPassenger } from "@/features/passengers/types";
import { faDate, faNum } from "@/shared/lib/format";
import { btn, card, EmptyState, ErrorState, Modal, notify, PageHeader, Skeleton, useConfirm } from "@/shared/ui";
import { dateOnly } from "@/shared/lib/format";

type ModalState = { p?: SavedPassenger };
const toValues = (p: SavedPassenger) => ({ national_id: p.NationalID, birth_date: dateOnly(p.BirthDate), is_foreign: p.IsForeign, first_name: p.FirstName ?? "", last_name: p.LastName ?? "" });

/** The user's passenger address book: everything saved here can be picked when creating a target. */
export function PassengersView() {
  const { data, error, isLoading, mutate } = useSavedPassengers();
  const [modal, setModal] = useState<ModalState | null>(null);
  const confirm = useConfirm();
  const list = data ?? [];

  const remove = async (p: SavedPassenger) => {
    if (await confirm({ title: "حذف مسافر", message: `«${p.NationalID}» از لیست مسافران حذف شود؟ تارگت‌های موجود تغییری نمی‌کنند.`, confirmLabel: "حذف", danger: true }))
      notify.run(async () => { await savedPassengers.remove(p.ID); await mutate(); }, "مسافر حذف شد");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="مسافران" subtitle="مسافرانی که ذخیره کنی هنگام ساخت تارگت از همین لیست انتخاب می‌شوند. هر مسافری که در تارگت وارد کنی هم خودکار اینجا ذخیره می‌شود.">
        <button className={btn} onClick={() => setModal({})}><Plus size={16} /> مسافر جدید</button>
      </PageHeader>

      {isLoading ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
        : error ? <ErrorState message={(error as Error).message} onRetry={() => mutate()} />
        : list.length === 0 ? <EmptyState icon={<UserRound size={28} />} title="هنوز مسافری ذخیره نشده" hint="اولین مسافر را اضافه کن یا یک تارگت بساز؛ مسافران تارگت خودکار ذخیره می‌شوند." action={<button className={btn} onClick={() => setModal({})}><Plus size={16} /> مسافر جدید</button>} />
        : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => (
              <article key={p.ID} className={`${card} animate-rise space-y-3 p-5`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200"><UserRound size={20} /></span>
                    <div>
                      <p className="font-extrabold text-slate-900" dir="ltr">{p.NationalID}</p>
                      <p className="text-xs text-slate-500">{p.IsForeign ? `اتباع خارجی${p.FirstName ? ` · ${p.FirstName} ${p.LastName ?? ""}` : ""}` : "تابعیت ایران"}</p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button aria-label="ویرایش" className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700" onClick={() => setModal({ p })}><Pencil size={16} /></button>
                    <button aria-label="حذف" className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition hover:bg-red-50 hover:text-red-600" onClick={() => remove(p)}><Trash2 size={16} /></button>
                  </div>
                </div>
                <p className="text-xs text-slate-500">تاریخ تولد: {faDate(p.BirthDate)}</p>
              </article>))}
          </div>)}
      {list.length > 0 && <p className="text-xs text-slate-400">{faNum(list.length)} مسافر ذخیره شده است.</p>}

      {modal && <Modal title={modal.p ? "ویرایش مسافر" : "مسافر جدید"} fields={passengerFields()} validate={validatePassenger}
        initial={modal.p ? toValues(modal.p) : DEFAULT_PASSENGER}
        onSubmit={async (v) => {
          const b = toPayload(v);
          await (modal.p ? savedPassengers.update(modal.p.ID, b) : savedPassengers.create(b));
          await Promise.all([mutate(), refreshSavedPassengers()]);
          notify.success(modal.p ? "مسافر بروزرسانی شد" : "مسافر ذخیره شد");
        }}
        onClose={() => setModal(null)} />}
    </div>
  );
}
