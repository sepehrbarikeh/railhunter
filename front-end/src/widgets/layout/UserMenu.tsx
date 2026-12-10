"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Settings, User as UserIcon } from "lucide-react";
import type { User } from "@/features/auth/types";

export function UserMenu({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const name = `${user.FirstName} ${user.LastName}`.trim() || user.Phone;
  const initial = (user.FirstName.trim() || user.Phone).slice(0, 1).toUpperCase();
  const row = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-indigo-700";
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} className="flex items-center gap-1.5 rounded-2xl py-1 pe-1 ps-1 sm:gap-3 sm:pe-2 text-start transition hover:bg-white/5">
        <ChevronDown size={18} className={`text-slate-500 transition ${open ? "rotate-180" : ""}`} />
        <span className="hidden leading-tight sm:block">
          <span className="block max-w-32 truncate text-[15px] font-bold text-slate-900">{name}</span>
          <span className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-full bg-emerald-400 dot-live" />آنلاین</span>
        </span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-linear-to-br from-[#f59e0b] to-[#ea580c] text-lg font-extrabold text-[#fff] shadow-[0_0_20px_rgb(245_158_11/.55)] ring-2 ring-white/15">{initial}</span>
      </button>
      {open && (
        <div role="menu" className="absolute end-0 top-full z-50 mt-2 w-56 animate-pop rounded-2xl border border-indigo-300/20 bg-white p-1.5 shadow-lift ">
          <Link role="menuitem" href="/profile" className={row} onClick={() => setOpen(false)}><UserIcon size={17} />پروفایل</Link>
          <Link role="menuitem" href="/settings" className={row} onClick={() => setOpen(false)}><Settings size={17} />تنظیمات</Link>
          <div className="my-1 h-px bg-indigo-300/10" />
          <button role="menuitem" className={row + " text-red-600! hover:bg-red-50!"} onClick={() => { setOpen(false); onLogout(); }}><LogOut size={17} />خروج</button>
        </div>)}
    </div>
  );
}
