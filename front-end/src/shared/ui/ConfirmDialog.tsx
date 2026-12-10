"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { Dialog } from "./Dialog";
import { btn, btn2, btnDanger } from "./styles";

type Opts = { title: string; message?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type Fn = (o: Opts) => Promise<boolean>;
const Ctx = createContext<Fn>(() => Promise.resolve(false));

/** `const confirm = useConfirm(); if (await confirm({ title: "…", danger: true })) …` — replaces window.confirm. */
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [o, setO] = useState<Opts | null>(null);
  const res = useRef<(v: boolean) => void>(() => {});
  const confirm = useCallback<Fn>((opts) => new Promise<boolean>((r) => { res.current = r; setO(opts); }), []);
  const close = useCallback((v: boolean) => { res.current(v); setO(null); }, []);
  return (
    <Ctx.Provider value={confirm}>
      {children}
      {o && (
        <Dialog size="sm" hideClose onClose={() => close(false)}>
          <div className="space-y-4 p-6 text-center">
            <div className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${o.danger ? "bg-red-50 text-red-600 ring-1 ring-red-200" : "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200"}`}>
              {o.danger ? <AlertTriangle size={26} /> : <HelpCircle size={26} />}
            </div>
            <div className="space-y-1"><h3 className="text-lg font-extrabold">{o.title}</h3>{o.message && <p className="text-sm leading-6 text-slate-500">{o.message}</p>}</div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button className={btn2 + " py-2.5 text-sm"} onClick={() => close(false)}>{o.cancelLabel ?? "انصراف"}</button>
              <button autoFocus className={o.danger ? btnDanger : btn} onClick={() => close(true)}>{o.confirmLabel ?? "تأیید"}</button>
            </div>
          </div>
        </Dialog>)}
    </Ctx.Provider>
  );
}
