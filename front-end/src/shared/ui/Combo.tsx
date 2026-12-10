"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Search } from "lucide-react";
import { inp } from "./styles";

// Persian/Arabic letter variants compare equal, so "كرمان" finds "کرمان".
const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/‌/g, " ").trim().toLowerCase();

/** Text input with a styled, searchable suggestion list (replaces the browser's plain datalist). */
export function Combo({ value, onChange, options, required, name }: { value: string; onChange: (v: string) => void; options: string[]; required?: boolean; name?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const q = norm(value);
  const shown = useMemo(() => {
    const starts: string[] = [], inside: string[] = [];
    for (const o of options) { const n = norm(o); if (!q || n.startsWith(q)) starts.push(o); else if (n.includes(q)) inside.push(o); }
    return [...starts, ...inside].slice(0, 40);
  }, [options, q]);

  useEffect(() => { setActive(0); }, [q]);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);
  useEffect(() => { (listRef.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" }); }, [active, open]);

  const pick = (o: string) => { onChange(o); setOpen(false); };
  const exact = options.some((o) => norm(o) === q);
  const visible = open && shown.length > 0 && !(exact && shown.length === 1);

  return (
    <div ref={box} className="relative">
      <input className={`${inp} pe-10`} name={name} required={required} value={value} autoComplete="off" role="combobox" aria-expanded={visible} aria-autocomplete="list"
        onFocus={() => setOpen(true)} onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, shown.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && visible && shown[active]) { e.preventDefault(); pick(shown[active]); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      <Search size={16} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400" />
      {visible && (
        <ul ref={listRef} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-indigo-200 bg-white p-1.5 shadow-lift animate-pop">
          {shown.map((o, i) => (
            <li key={o} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(o); }}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${i === active ? "bg-indigo-50 text-indigo-700" : "text-slate-700"}`}>
              <MapPin size={15} className={i === active ? "text-indigo-500" : "text-slate-300"} />
              <Highlight text={o} q={value.trim()} />
            </li>))}
        </ul>)}
    </div>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const i = q ? norm(text).indexOf(norm(q)) : -1;
  if (i < 0) return <span>{text}</span>;
  return <span>{text.slice(0, i)}<mark className="rounded bg-indigo-100 px-0.5 text-indigo-700">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</span>;
}
