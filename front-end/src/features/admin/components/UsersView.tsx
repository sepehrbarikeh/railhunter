"use client";
import { Plus, ShieldCheck, Ticket, Trash2, User } from "lucide-react";
import Link from "next/link";
import useSWR, { mutate as globalMutate } from "swr";
import { auth } from "@/features/auth/api";
import { useState } from "react";
import { users } from "@/features/admin/api";
import type { PublicUser } from "@/features/admin/types";
import { ADMIN_TARGETS_KEY, useUsers } from "@/features/admin/hooks";
import { faDate } from "@/shared/lib/format";
import { btn, btn2, card, EmptyState, ErrorState, Field, Modal, notify, PageHeader, Pagination, Skeleton, th, useConfirm } from "@/shared/ui";
import { usePaged } from "@/shared/hooks/usePaged";

const fields: Field[] = [
  { name: "first_name", label: "نام" }, { name: "last_name", label: "نام خانوادگی" },
  { name: "phone", label: "شماره موبایل", ltr: true }, { name: "password", label: "رمز عبور (حداقل ۸ کاراکتر)", type: "password", ltr: true },
  { name: "is_admin", label: "دسترسی مدیر", type: "checkbox" },
];
export function UsersView() {
  const { data, error, isLoading, mutate } = useUsers(); const [open, setOpen] = useState(false);
  const page = usePaged(data ?? [], 10);
  const confirm = useConfirm();
  const { data: me } = useSWR("me", auth.me);
  const remove = async (u: PublicUser) => {
    const name = `${u.first_name} ${u.last_name}`.trim() || u.phone;
    if (await confirm({ title: "حذف کاربر؟", message: `«${name}» و همه‌ی تارگت‌ها، مسافران و اعلان‌های او برای همیشه حذف می‌شود. این کار برگشت‌پذیر نیست.`, confirmLabel: "حذف کاربر", danger: true }))
      notify.run(async () => { await users.remove(u.id); await mutate(); await globalMutate(ADMIN_TARGETS_KEY); }, "کاربر حذف شد");
  };
  return (
    <>
      <PageHeader title="کاربران" subtitle="مدیریت کاربران سیستم"><button className={btn} onClick={() => setOpen(true)}><Plus size={16} /> کاربر جدید</button></PageHeader>
      {error && !data ? <ErrorState message={error.message} onRetry={() => mutate()} /> : isLoading ? <Skeleton className="h-56" /> : !data?.length ? <EmptyState icon={<User size={30} />} title="کاربری وجود ندارد" /> : (
        <>
          <div className={card + " overflow-x-auto"}><table className="w-full min-w-140 text-sm">
            <thead className="bg-slate-50/80"><tr>{["نام و نام خانوادگی", "موبایل", "نقش", "تاریخ ساخت", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{page.items.map((u) => (
              <tr key={u.id} className="border-t border-slate-100 transition hover:bg-slate-50/60">
                <td className="px-4 py-3.5 font-semibold">{`${u.first_name} ${u.last_name}`.trim() || u.phone}</td>
                <td className="px-4 py-3.5 text-start font-semibold" dir="rtl">{u.phone}</td>
                <td><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${u.is_admin ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-slate-100 text-slate-600 ring-slate-200"}`}>{u.is_admin && <ShieldCheck size={12} />}{u.is_admin ? "مدیر" : "کاربر"}</span></td>
                <td className="text-start px-4">{faDate(u.created_at)}</td>
                <td className="px-4 py-3.5"><div className="flex justify-end gap-2">
                  <Link href={`/admin/targets?user=${u.id}`} className={btn2}><Ticket size={14} /> تارگت‌ها</Link>
                  {u.id !== me?.ID && <button className={btn2 + " text-red-600! border-red-200! hover:bg-red-50!"} onClick={() => remove(u)}><Trash2 size={14} /> حذف</button>}
                </div></td></tr>))}</tbody>
          </table></div>
          <Pagination {...page} />
        </>)}
      {open && <Modal title="کاربر جدید" fields={fields} initial={{ is_admin: false }}
        validate={(v) => !String(v.first_name ?? "").trim() || !String(v.last_name ?? "").trim() ? "نام و نام خانوادگی را وارد کنید" : String(v.password).length < 8 ? "رمز عبور حداقل ۸ کاراکتر باشد" : null}
        onSubmit={async (v) => { await users.create({ first_name: v.first_name.trim(), last_name: v.last_name.trim(), phone: v.phone.trim(), password: v.password, is_admin: !!v.is_admin }); await mutate(); notify.success("کاربر ساخته شد"); }} onClose={() => setOpen(false)} />}
    </>
  );
}
