"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Bell, ChevronLeft, LogOut, MapPin, User, type LucideIcon } from "lucide-react";
import { auth } from "@/features/auth/api";
import { clearSession } from "@/shared/lib/session";
import { card, PageHeader, useConfirm } from "@/shared/ui";

const ITEMS: { href: string; title: string; desc: string; icon: LucideIcon; tone: string }[] = [
  { href: "/profile", title: "پروفایل", desc: "اطلاعات حساب کاربری و نقش شما", icon: User, tone: "bg-violet-500/20 text-violet-600" },
  { href: "/notifications", title: "اعلان‌ها", desc: "رویدادهای تارگت‌ها و رزروها", icon: Bell, tone: "bg-amber-500/20 text-amber-600" },
  { href: "/stations", title: "ایستگاه‌ها", desc: "فهرست ایستگاه‌های شناخته‌شده", icon: MapPin, tone: "bg-sky-500/20 text-sky-600" },
  { href: "/system", title: "وضعیت سرویس", desc: "health، ready و متریک‌های سرور", icon: Activity, tone: "bg-emerald-500/20 text-emerald-600" },
];

export function SettingsView() {
  const r = useRouter(); const confirm = useConfirm();
  const logout = async () => {
    if (!(await confirm({ title: "خروج از حساب؟", message: "برای ادامه باید دوباره وارد شوی.", confirmLabel: "خروج", danger: true }))) return;
    try { await auth.logout(); } catch {} await clearSession(); r.push("/login");
  };
  return (
    <>
      <PageHeader title="تنظیمات" subtitle="حساب، اعلان‌ها و ابزارهای کمکی" />
      <div className="grid gap-4 sm:grid-cols-2">
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} className={`${card} group flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:border-indigo-300/40`}>
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${i.tone}`}><i.icon size={26} /></span>
            <span className="min-w-0 flex-1"><span className="block text-lg font-extrabold text-slate-900">{i.title}</span><span className="block text-sm text-slate-500">{i.desc}</span></span>
            <ChevronLeft size={20} className="text-slate-400 transition group-hover:-translate-x-1 group-hover:text-indigo-700" />
          </Link>))}
      </div>
      <button onClick={logout} className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 transition hover:brightness-125"><LogOut size={16} />خروج از حساب</button>
    </>
  );
}
