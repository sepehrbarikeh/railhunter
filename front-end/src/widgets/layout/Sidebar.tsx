"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import useSWR from "swr";
import { captchas } from "@/features/captcha/api";
import { faNum } from "@/shared/lib/format";
import { APP_VERSION } from "@/shared/lib/meta";
import { ADMIN_NAV, NAV, isActive, type NavItem } from "./nav";

export function Sidebar({ isAdmin, open, onClose }: { isAdmin: boolean; open: boolean; onClose: () => void }) {
  const path = usePathname();
  // shares its cache key with <CaptchaGate/>, so no extra request
  const { data: pendingCaptchas = [] } = useSWR("captchas", captchas.pending, { refreshInterval: 3000, shouldRetryOnError: false });
  const item = (n: NavItem) => {
    const on = isActive(path, n);
    const count = n.href === "/captchas" ? pendingCaptchas.length : 0;
    return (
      <Link key={n.href} href={n.href} onClick={onClose} aria-current={on ? "page" : undefined} className={`rh-nav-link ${on ? "is-active" : ""}`}>
        <n.icon size={20} strokeWidth={on ? 2.2 : 1.8} className="shrink-0" />
        <span className="truncate">{n.label}</span>
        {count > 0 && <span className="rh-nav-count">{faNum(count)}</span>}
      </Link>);
  };
  return (
    <aside className={`rh-sidebar ${open ? "is-open" : ""}`}>
      <div className="rh-sidebar-top"><span className="text-sm font-bold text-slate-600">منو</span><button className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-indigo-700" onClick={onClose} aria-label="بستن"><X size={20} /></button></div>
      <nav className="space-y-2">{NAV.map(item)}</nav>
      {isAdmin && <nav className="mt-6 space-y-2"><p className="px-3 pb-1 text-xs font-bold text-slate-400">مدیریت</p>{ADMIN_NAV.map(item)}</nav>}
      <p className="mt-auto pt-6 text-center text-xs text-slate-400" dir="ltr">RailHunter v{APP_VERSION}</p>
    </aside>
  );
}
