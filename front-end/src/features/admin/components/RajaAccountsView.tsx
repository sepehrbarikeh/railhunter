"use client";
import { useState } from "react";
import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { rajaAccounts } from "@/features/admin/api";
import { useRajaAccounts } from "@/features/admin/hooks";
import { faDateTime } from "@/shared/lib/format";
import { btn, btn2, card, EmptyState, ErrorState, Field, Modal, notify, PageHeader, Pagination, Skeleton, th, useConfirm } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";
import type { RajaAccount } from "@/features/admin/types";

const fields = (edit: boolean): Field[] => [
  { name: "username", label: "نام کاربری راجا", ltr: true, optional: edit },
  { name: "password", label: edit ? "رمز عبور (خالی = بدون تغییر)" : "رمز عبور راجا", type: "password", ltr: true, optional: edit },
  { name: "phone", label: "شماره موبایل", ltr: true, optional: edit }, { name: "is_active", label: "فعال", type: "checkbox" },
];
export function RajaAccountsView() {
  const { data, error, isLoading, mutate } = useRajaAccounts(); const [modal, setModal] = useState<{ a?: RajaAccount } | null>(null);
  const confirm = useConfirm();
  const page = usePaged(data ?? [], 10);
  const remove = async (a: RajaAccount) => {
    if (await confirm({ title: "حذف حساب راجا؟", message: `حساب «${a.username}» حذف می‌شود.`, confirmLabel: "حذف", danger: true }))
      notify.run(async () => { await rajaAccounts.remove(a.id); await mutate(); }, "حساب حذف شد");
  };
  return (
    <>
      <PageHeader title="حساب‌های راجا" subtitle="حساب‌هایی که برای جستجو و رزرو استفاده می‌شوند"><button className={btn} onClick={() => setModal({})}><Plus size={16} /> حساب جدید</button></PageHeader>
      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading ? <Skeleton className="h-56" /> : !data?.length ? <EmptyState icon={<KeyRound size={30} />} title="حسابی ثبت نشده" hint="برای شروع جستجو یک حساب راجا اضافه کن." /> : (
        <>
          <div className={card + " overflow-x-auto"}><table className="w-full min-w-160 text-sm">
            <thead className="bg-slate-50/80"><tr>{["نام کاربری", "موبایل", "وضعیت", "در حال استفاده", "آخرین استفاده", ""].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
            <tbody>{page.items.map((a) => (
              <tr key={a.id} className="border-t border-slate-100 transition hover:bg-slate-50/60">
                <td className="px-4 py-3.5 text-start font-semibold" dir="rtl">{a.username}</td><td dir="rtl" className="text-start">{a.phone}</td>
                <td><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${a.is_active ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-100 text-slate-600 ring-slate-200"}`}>{a.is_active ? "فعال" : "غیرفعال"}</span></td>
                <td className="px-10 text-start">{a.in_use ? "بله" : "خیر"}</td><td>{faDateTime(a.last_used_at)}</td>
                <td className="space-x-2 space-x-reverse px-4 py-3.5 text-end"><button className={btn2} onClick={() => setModal({ a })}><Pencil size={13} />ویرایش</button>
                  <button className={btn2 + " text-red-600! border-red-200! hover:bg-red-50! mr-2"} onClick={() => remove(a)}><Trash2 size={13} />حذف</button></td>
              </tr>))}</tbody>
          </table></div>
          <Pagination {...page} />
        </>)}
      {modal && <Modal title={modal.a ? "ویرایش حساب" : "حساب جدید"} fields={fields(!!modal.a)}
        initial={modal.a ? { username: modal.a.username, phone: modal.a.phone, is_active: modal.a.is_active } : { is_active: true }}
        onSubmit={async (v) => {
          if (!modal.a) await rajaAccounts.create({ username: v.username, password: v.password, phone: v.phone, is_active: !!v.is_active });
          else { const b: any = { is_active: !!v.is_active }; (["username", "password", "phone"] as const).forEach((k) => v[k] && (b[k] = v[k])); await rajaAccounts.update(modal.a.id, b); }
          await mutate(); notify.success(modal.a ? "حساب بروزرسانی شد" : "حساب ساخته شد");
        }} onClose={() => setModal(null)} />}
    </>
  );
}
