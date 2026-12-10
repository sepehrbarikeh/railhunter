import { Activity, CircleHelp, CreditCard, Gauge, Contact, Home, KeyRound, Power, Settings, ShieldCheck, Target, Ticket, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; /** extra path prefixes that keep this item highlighted */ also?: string[] };
export const NAV: NavItem[] = [
  { href: "/dashboard", label: "داشبورد", icon: Home },
  { href: "/targets", label: "تارگت‌ها", icon: Target },
  { href: "/passengers", label: "مسافران", icon: Contact },
  { href: "/captchas", label: "کپچاها", icon: ShieldCheck },
  { href: "/payments", label: "پرداخت‌ها", icon: CreditCard },
  { href: "/settings", label: "تنظیمات", icon: Settings, also: ["/profile", "/notifications", "/stations", "/system"] },
  { href: "/help", label: "راهنما", icon: CircleHelp },
];
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin/users", label: "کاربران", icon: Users },
  { href: "/admin/targets", label: "تارگت‌های کاربران", icon: Ticket },
  { href: "/admin/raja-accounts", label: "حساب‌های راجا", icon: KeyRound },
  { href: "/admin/bot", label: "تایمر خاموشی ربات", icon: Power },
  { href: "/admin/monitor", label: "مانیتور سیستم", icon: Gauge },
];
export { Activity };
export const isActive = (path: string, n: NavItem) => [n.href, ...(n.also ?? [])].some((h) => path === h || path.startsWith(`${h}/`));
