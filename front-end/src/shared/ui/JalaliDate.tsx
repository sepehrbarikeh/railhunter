"use client";
import { useEffect, useState } from "react";
import { jalaaliMonthLength, toGregorian, toJalaali } from "jalaali-js";
import { inp } from "./styles";

const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const n = (x: number) => x.toLocaleString("fa-IR", { useGrouping: false });
const pad = (x: number) => String(x).padStart(2, "0");
type J = { y: number; m: number; d: number };
const parse = (v?: string): J => {
  if (!v) return { y: 0, m: 0, d: 0 };
  const [a, b, c] = v.slice(0, 10).split("-").map(Number);
  const j = toJalaali(a, b, c);
  return { y: j.jy, m: j.jm, d: j.jd };
};
const key = (t: J) => t.y * 10000 + t.m * 100 + t.d;

/** Jalali date picker. value/onChange/min use Gregorian "YYYY-MM-DD" (what the API expects). Dates before `min` are not offered at all. */
export function JalaliDate({ value, onChange, past, min }: { value?: string; onChange: (v: string) => void; past?: boolean; min?: string }) {
  const [s, setS] = useState(parse(value));
  const mj = min ? parse(min) : null;
  const nowY = toJalaali(new Date()).jy;
  const from = past ? nowY - 100 : mj?.y ?? nowY, to = Math.max(past ? nowY : (mj?.y ?? nowY) + 2, s.y);
  const ey = s.y || mj?.y || 0, em = s.m || mj?.m || 0;
  const sameY = !!mj && ey === mj.y, sameM = sameY && em === mj!.m;
  const dFrom = sameM ? mj!.d : 1, mFrom = sameY ? mj!.m : 1;
  const dLen = ey && em ? jalaaliMonthLength(ey, em) : 31;
  const emit = (t: J) => { const g = toGregorian(t.y, t.m, t.d); onChange(`${g.gy}-${pad(g.gm)}-${pad(g.gd)}`); };
  const set = (k: keyof J, val: number) => {
    let t = { ...s, [k]: val };
    if (t.y && t.m && t.d) t.d = Math.min(t.d, jalaaliMonthLength(t.y, t.m));
    if (mj && t.y && t.m && t.d && key(t) < key(mj)) t = { ...mj };
    setS(t);
    if (t.y && t.m && t.d) emit(t);
  };
  // follow outside changes of `value` (e.g. picking a saved passenger fills the birth date)
  useEffect(() => { const p = parse(value); if (value && key(p) !== key(s)) setS(p); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  // if `min` moves past the chosen date (e.g. start date changed), bump the value up
  useEffect(() => { if (mj && s.y && s.m && s.d && key(s) < key(mj)) { setS({ ...mj }); emit(mj); } }, [min]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = (k: keyof J, ph: string, items: [number, string][]) => (
    <select className={inp} value={s[k] || ""} onChange={(e) => set(k, Number(e.target.value))}>
      <option value="">{ph}</option>{items.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  return (
    <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
      {sel("d", "روز", Array.from({ length: dLen - dFrom + 1 }, (_, i) => [dFrom + i, n(dFrom + i)]))}
      {sel("m", "ماه", MONTHS.map((m, i): [number, string] => [i + 1, m]).filter(([v]) => v >= mFrom))}
      {sel("y", "سال", Array.from({ length: to - from + 1 }, (_, i): [number, string] => [from + i, n(from + i)]))}
    </div>
  );
}
