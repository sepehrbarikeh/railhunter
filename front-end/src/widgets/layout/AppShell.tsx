"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Menu } from "lucide-react";
import { toast } from "sonner";
import useSWR from "swr";
import { auth } from "@/features/auth/api";
import { useNotifications } from "@/features/notifications/hooks";
import { CaptchaGate } from "@/features/captcha/components/CaptchaGate";
import { Sidebar } from "@/widgets/layout/Sidebar";
import { Logo } from "@/widgets/layout/Logo";
import { Skeleton } from "@/shared/ui";
import { clearSession } from "@/shared/lib/session";
import { faNum } from "@/shared/lib/format";
import { UserMenu } from "@/widgets/layout/UserMenu";
import { ApiClientError } from "@/shared/api/client";

export function AppShell({ children }: { children: React.ReactNode }) {
  const r = useRouter(); const path = usePathname();
  const { data: me, error: meError, mutate: refreshMe } = useSWR("me", auth.me, { revalidateOnFocus: false, shouldRetryOnError: false });
  const { data: notes } = useNotifications();
  const [open, setOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  const authFailed = [meError].some((error) => error instanceof ApiClientError && (error.status === 401 || error.code === "AUTH_REQUIRED"));
  useEffect(() => { if (authFailed) r.replace("/login"); }, [authFailed, r]);
  useEffect(() => { setOpen(false); }, [path]);

  // Live toast for notifications that arrive while the app is open (the first load only seeds the set).
  useEffect(() => {
    if (!notes) return;
    if (seen.current === null) { seen.current = new Set(notes.map((n) => n.ID)); return; }
    notes.filter((n) => !seen.current!.has(n.ID)).forEach((n) => {
      seen.current!.add(n.ID);
      if (!n.IsRead) toast(n.Title, { description: n.Message, duration: 8000, action: { label: "مشاهده", onClick: () => r.push("/notifications") } });
    });
  }, [notes, r]);

  const unread = notes?.filter((n) => !n.IsRead).length ?? 0;
  const logout = async () => { try { await auth.logout(); } catch {} await clearSession(); r.push("/login"); };
  if (meError && !authFailed) {
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <section className="glass max-w-md space-y-4 p-8 text-center" role="alert">
          <h1 className="text-xl font-extrabold text-slate-900">ارتباط با سرویس برقرار نشد</h1>
          <p className="text-sm leading-7 text-slate-500">برنامه در حال اجراست، اما backend پاسخ نمی‌دهد. اتصال را بررسی کن و دوباره تلاش کن.</p>
          <button className="rounded-xl bg-linear-to-l from-[#0d8a99] to-[#14a6ba] px-5 py-2.5 text-sm font-bold text-[#fff]" onClick={() => { void refreshMe(); }}>تلاش دوباره</button>
        </section>
      </main>
    );
  }
  if (!me) return <div className="grid min-h-screen place-items-center"><div className="w-48 space-y-3"><Skeleton className="h-10" /><Skeleton className="h-4" /></div></div>;
  return (
    <div className="rh-app">
      <header className="rh-header">
        <Link href="/dashboard" aria-label="RailHunter" className="shrink-0"><Logo /></Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link href="/notifications" className="rh-bell" aria-label={`اعلان‌ها${unread ? `، ${faNum(unread)} خوانده‌نشده` : ""}`}>
            <Bell size={24} strokeWidth={1.8} />
            {unread > 0 && <span>{faNum(unread)}</span>}
          </Link>
          <UserMenu user={me} onLogout={logout} />
          <button onClick={() => setOpen(true)} aria-label="منو" className="rh-menu-button md:hidden"><Menu size={22} /></button>
        </div>
      </header>
      {open && <div className="fixed inset-0 z-40 animate-fade bg-slate-900/35 backdrop-blur-sm md:hidden" onClick={() => setOpen(false)} />}
      <CaptchaGate />
      <div className="rh-body">
        <Sidebar isAdmin={me.IsAdmin} open={open} onClose={() => setOpen(false)} />
        <main className="rh-main">
          <div className="rh-content space-y-6">{children}</div>
          <footer className="rh-footer">
            <span>طراحی شده توسط</span>
            <a href="https://sepehr-nine.vercel.app/" target="_blank" rel="noreferrer"><span dir="rtl">سپهر باریکه</span><span aria-hidden="true">|</span><span dir="ltr">Sepehr Barikeh</span></a>
          </footer>
        </main>
      </div>
    </div>
  );
}
