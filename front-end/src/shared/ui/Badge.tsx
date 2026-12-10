const L: Record<string, [string, string]> = {
  SCHEDULED: ["زمان‌بندی شده", "bg-amber-50 text-amber-700 ring-amber-200"],
  ACTIVE: ["فعال", "bg-emerald-50 text-emerald-600 ring-emerald-200"],
  STOPPED: ["متوقف", "bg-red-50 text-red-600 ring-red-200"],
  RESERVED: ["رزرو شده", "bg-sky-50 text-sky-600 ring-sky-200"],
  COMPLETED: ["تکمیل شده", "bg-violet-50 text-violet-600 ring-violet-200"],
  FAILED: ["ناموفق", "bg-red-50 text-red-600 ring-red-200"],
};
const DOT: Record<string, string> = {
  SCHEDULED: "bg-amber-500", ACTIVE: "bg-emerald-500 dot-live", STOPPED: "bg-red-500",
  RESERVED: "bg-sky-500", COMPLETED: "bg-violet-500", FAILED: "bg-red-500",
};
export const STATUS_LABEL = (s: string) => L[s]?.[0] ?? s;
export function Badge({ status, label }: { status: string; label?: string }) {
  const [t, c] = L[status] ?? [status, "bg-slate-100 text-slate-600 ring-slate-200"];
  return <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ring-1 ring-inset ${c}`}><span className={`h-2 w-2 rounded-full ${DOT[status] ?? "bg-slate-400"}`} />{label ?? t}</span>;
}
