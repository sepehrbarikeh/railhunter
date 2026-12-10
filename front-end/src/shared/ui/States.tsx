import { AlertCircle, RefreshCw } from "lucide-react";
import { btn, card } from "./styles";

export function Skeleton({ className = "" }: { className?: string }) { return <div className={`skeleton rounded-2xl ${className}`} />; }

export function EmptyState({ icon, title, hint, action }: { icon: React.ReactNode; title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="flex animate-rise flex-col items-center gap-3 rounded-3xl border border-dashed border-indigo-300/25 bg-slate-50 px-6 py-14 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/15 text-indigo-600 ring-1 ring-indigo-300/20">{icon}</div>
      <div><p className="text-base font-bold text-slate-900">{title}</p>{hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}</div>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className={`${card} flex flex-col items-center gap-3 p-10 text-center`}>
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-500"><AlertCircle size={26} /></div>
      <p className="text-sm text-slate-600">{message || "دریافت اطلاعات ناموفق بود."}</p>
      {onRetry && <button className={btn} onClick={onRetry}><RefreshCw size={16} /> تلاش مجدد</button>}
    </div>
  );
}
