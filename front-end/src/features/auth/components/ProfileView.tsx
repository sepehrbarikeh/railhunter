"use client";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { LogOut } from "lucide-react";
import { auth } from "@/features/auth/api";
import { faDate } from "@/shared/lib/format";
import { btn2, card, PageHeader, Skeleton, useConfirm } from "@/shared/ui";
import { clearSession } from "@/shared/lib/session";

export function ProfileView() {
  const r = useRouter(); const confirm = useConfirm();
  const { data: u } = useSWR("me", auth.me, { revalidateOnFocus: false });
  const fullName = u ? `${u.FirstName} ${u.LastName}`.trim() : "";
  const displayName = fullName || u?.Phone;
  const initials = `${u?.FirstName.trim().slice(0, 1) ?? ""}${u?.LastName.trim().slice(0, 1) ?? ""}`;
  const rows = u ? [["نام و نام خانوادگی", displayName], ["شماره موبایل", <span dir="ltr" key="p">{u.Phone}</span>], ["نقش", u.IsAdmin ? "مدیر سیستم" : "کاربر عادی"], ["تاریخ عضویت", faDate(u.CreatedAt)]] : [];
  const logout = async () => {
    if (!(await confirm({ title: "خروج از حساب؟", message: "برای ادامه باید دوباره وارد شوی.", confirmLabel: "خروج", danger: true }))) return;
    try { await auth.logout(); } catch {} await clearSession(); r.push("/login");
  };
  return (
    <>
      <PageHeader title="پروفایل" subtitle="اطلاعات حساب کاربری شما" />
      {!u ? <Skeleton className="h-40 max-w-xl" /> : (
        <div className={card + " max-w-xl overflow-hidden"}>
          <div className="flex items-center gap-4 bg-linear-to-l from-[#0d8a99] to-[#2bb5c4] p-5 text-[#fff]">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-indigo-400 text-xl font-extrabold text-[#fff]">{initials}</span>
            <div><div className="text-lg font-bold">{displayName}</div><div dir="ltr" className="text-start text-sm text-slate-300">{u.Phone}</div></div>
          </div>
          <div className="divide-y divide-slate-100">{rows.map(([k, v]) => <div key={k as string} className="flex items-center justify-between p-4 text-sm"><span className="text-slate-500">{k}</span><span className="font-semibold">{v}</span></div>)}</div>
        </div>)}
      <button className={btn2 + " px-4 py-2.5 text-sm text-red-600! border-red-200! hover:bg-red-50!"} onClick={logout}><LogOut size={16} />خروج از حساب</button>
    </>
  );
}
