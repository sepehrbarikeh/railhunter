"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** Base accessible dialog: backdrop, Esc to close, body scroll lock, bottom-sheet on mobile. */
export function Dialog({ title, onClose, children, size = "lg", hideClose }: { title?: string; onClose: () => void; children: React.ReactNode; size?: "sm" | "lg"; hideClose?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex animate-fade items-end justify-center bg-slate-900/35 backdrop-blur-md sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`flex max-h-[92vh] w-full animate-pop flex-col overflow-hidden rounded-t-3xl border border-indigo-300/20 bg-linear-to-b from-white to-white text-slate-900 shadow-lift sm:rounded-3xl ${size === "sm" ? "max-w-sm" : "max-w-lg"}`}>
        {title && (
          <div className="flex items-center justify-between border-b border-indigo-300/10 px-6 py-4">
            <h2 className="text-lg font-extrabold">{title}</h2>
            {!hideClose && <button type="button" onClick={onClose} aria-label="بستن" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-indigo-700"><X size={18} /></button>}
          </div>)}
        {children}
      </div>
    </div>, document.body);
}
