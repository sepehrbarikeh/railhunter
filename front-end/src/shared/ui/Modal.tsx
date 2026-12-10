"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { btn, btn2, inp } from "./styles";
import { JalaliDate } from "./JalaliDate";
import { Combo } from "./Combo";
import { Dialog } from "./Dialog";
import { faNum } from "@/shared/lib/format";
import { normalizeDigits } from "@/shared/lib/validators";

type Vals = Record<string, any>;
/** set(MANY, obj) merges several values at once (calling set() in a loop would keep only the last one). */
const MANY = "*";
export type Field = {
  min?: string | ((v: Vals) => string | undefined); max?: number; step?: number; unit?: string;
  hint?: { text: string; tone?: "error"; action?: { label: string; onClick: () => void } };
  name: string; label: string; type?: string; options?: { value: string; label: string }[]; multi?: boolean;
  list?: string[]; past?: boolean; optional?: boolean; ltr?: boolean; sub?: Field[]; rowDefault?: Record<string, any>;
  /** type "pick": choosing an entry copies its values into the form (the select itself keeps no value). */
  picks?: { label: string; values: Vals }[];
  /** Show the field only while this returns true (given the current values). */
  showIf?: (v: Vals) => boolean;
};

const idKey = (x: unknown) => normalizeDigits(String(x ?? "")).replace(/[\s\-\u200c]/g, "").toUpperCase();

function Inputs({ fields, v, set, used }: { fields: Field[]; v: Vals; set: (k: string, val: any) => void; used?: string[] }) {
  // saved entries already chosen in another row are not offered again
  const taken = new Set((used ?? []).map(idKey));
  return (
    <>{fields.map((f) => {
      if (f.showIf && !f.showIf(v)) return null;
      const val = v[f.name];
      if (f.type === "pick") return (
        <select key={f.name} aria-label={f.label} className={inp} value="" onChange={(e) => { const p = f.picks?.[Number(e.target.value)]; if (p) set(MANY, p.values); }}>
          <option value="">{f.label}…</option>{(f.picks ?? []).map((p, i) => taken.has(idKey(p.values.national_id)) ? null : <option key={i} value={i}>{p.label}</option>)}
        </select>);
      if (f.type === "checkbox") return (
        <label key={f.name} className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-indigo-500" checked={!!val} onChange={(e) => set(f.name, e.target.checked)} />{f.label}
        </label>);
      return (
        <div key={f.name} className="space-y-1.5">
          <label className="text-sm font-medium text-slate-600">{f.label}</label>
          {f.type === "rows" ? <Rows f={f} rows={val ?? []} onChange={(r) => set(f.name, r)} />
            : f.type === "range" ? <Range f={f} val={val} onChange={(x) => set(f.name, x)} />
            : f.type === "checks" ? <Checks f={f} val={val ?? []} onChange={(x) => set(f.name, x)} />
            : f.type === "jdate" ? <JalaliDate value={val} past={f.past} min={typeof f.min === "function" ? f.min(v) : f.min} onChange={(x) => set(f.name, x)} />
            : f.multi ? (
              <div className="flex flex-wrap gap-2">{f.options!.map((o) => { const sel = (val ?? []).includes(o.value); return (
                <button type="button" key={o.value} onClick={() => set(f.name, sel ? val.filter((x: string) => x !== o.value) : [...(val ?? []), o.value])}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${sel ? "border-indigo-400/60 bg-indigo-500/25 text-slate-900" : "border-indigo-300/15 bg-slate-50 text-slate-500"}`}>{o.label}</button>); })}</div>
            ) : f.options ? (
              <select className={inp} required value={val ?? ""} onChange={(e) => set(f.name, e.target.value)}>
                <option value="">انتخاب کنید…</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.list ? (
              <Combo value={val ?? ""} onChange={(x) => set(f.name, x)} options={f.list} required={!f.optional} />
            ) : (
              <input className={inp} dir={f.ltr ? "ltr" : undefined} required={!f.optional} type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined}
                value={val ?? ""} onChange={(e) => set(f.name, e.target.value)} />
            )}
          {f.hint && (
            <p className={`flex flex-wrap items-center gap-2 text-xs ${f.hint.tone === "error" ? "text-red-600" : "text-slate-400"}`}>
              {f.hint.text}{f.hint.action && <button type="button" onClick={f.hint.action.onClick} className="rounded-lg bg-indigo-500 px-2.5 py-1 font-semibold text-[#fff]">{f.hint.action.label}</button>}
            </p>)}
        </div>);
    })}</>
  );
}

function Rows({ f, rows, onChange }: { f: Field; rows: Vals[]; onChange: (r: Vals[]) => void }) {
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-indigo-300/15 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            مسافر {(i + 1).toLocaleString("fa-IR")}
            {rows.length > 1 && <button type="button" aria-label="حذف" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="text-red-500"><Trash2 size={16} /></button>}
          </div>
          <Inputs fields={f.sub!} v={r} used={rows.filter((_, j) => j !== i).map((x) => x.national_id)} set={(k, val) => onChange(rows.map((x, j) => (j === i ? (k === MANY ? { ...x, ...val } : { ...x, [k]: val }) : x)))} />
        </div>))}
      <button type="button" className={btn2 + " w-full"} onClick={() => onChange([...rows, { ...f.rowDefault }])}><Plus size={14} /> افزودن مسافر</button>
    </div>
  );
}

export function Modal({ title, fields, initial = {}, validate, onSubmit, onClose }: {
  title: string; fields: Field[]; initial?: Vals; validate?: (v: any) => string | null; onSubmit: (v: any) => Promise<any>; onClose: () => void;
}) {
  const [v, setV] = useState<Vals>(initial);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const missing = fields.find((f) => f.type === "jdate" && !f.optional && !v[f.name]);
    const bad = missing ? `«${missing.label}» را کامل وارد کنید` : validate?.(v);
    if (bad) return setErr(bad);
    setBusy(true);
    try {
      const o = { ...v }; fields.forEach((f) => { if (f.type === "number") o[f.name] = Number(o[f.name] || 0); });
      await onSubmit(o); onClose();
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <Inputs fields={fields} v={v} set={(k, val) => setV((p) => (k === MANY ? { ...p, ...val } : { ...p, [k]: val }))} />
          {err && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-indigo-300/10 bg-slate-50 px-6 py-4">
          <button type="button" className={btn2 + " px-4 py-2.5 text-sm"} onClick={onClose}>انصراف</button>
          <button className={btn} disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function Checks({ f, val, onChange }: { f: Field; val: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {f.options!.map((o) => { const on = val.includes(o.value); return (
        <label key={o.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition ${on ? "border-indigo-400/60 bg-indigo-500/15 font-semibold text-slate-900" : "border-indigo-300/15 bg-slate-50 text-slate-600"}`}>
          <input type="checkbox" className="h-4 w-4 accent-indigo-500" checked={on} onChange={() => onChange(on ? val.filter((x) => x !== o.value) : [...val, o.value])} />{o.label}
        </label>); })}
    </div>
  );
}

function Range({ f, val, onChange }: { f: Field; val: any; onChange: (v: number) => void }) {
  const n = Number(val || 0), max = f.max ?? 100;
  return (
    <div className="space-y-3 rounded-xl border border-indigo-300/15 bg-white px-4 py-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-bold text-slate-900">{n ? `تا ${faNum(n)} ${f.unit ?? ""}` : "بدون محدودیت"}</span>
        {n > 0 && <button type="button" onClick={() => onChange(0)} className="text-xs text-slate-400 hover:text-slate-700">حذف محدودیت</button>}
      </div>
      <input type="range" className="range" min={0} max={max} step={f.step ?? 1} value={n} style={{ "--p": `${(n / max) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <div className="flex justify-between text-xs text-slate-400"><span>{faNum(0)}</span><span>{faNum(max)}</span></div>
    </div>
  );
}
