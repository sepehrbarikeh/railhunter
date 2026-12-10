export const faNum = (n: number) => n.toLocaleString("fa-IR");

/** The backend works in Tehran time (UTC+03:30, no DST). */
export const TEHRAN_OFFSET = "+03:30";
const TZ = "Asia/Tehran";

const D = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "long", day: "numeric", timeZone: TZ });
const DT = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ });
export const faDate = (s?: string | null) => (s ? D.format(new Date(s)) : "—");
/** "تاریخ · ساعت A تا B" for a same-day window (the normal case), otherwise "از … تا …". */
export const faWindow = (from?: string | null, to?: string | null) => {
  if (!from || !to) return "—";
  if (dateOnly(from) === dateOnly(to)) return `${D.format(new Date(from))} · ساعت ${faDigits(timeOnly(from))} تا ${faDigits(timeOnly(to))}`;
  return `از ${DT.format(new Date(from))} تا ${DT.format(new Date(to))}`;
};
const faDigits = (s: string) => s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
export const faDateTime = (s?: string | null) => (s ? DT.format(new Date(s)) : "—");

// en-CA gives YYYY-MM-DD, en-GB gives HH:MM (24h) — both in Tehran time.
const ISO_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const ISO_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

/** Tehran calendar date "YYYY-MM-DD" of an instant. */
export const dateOnly = (s?: string) => (s ? ISO_DATE.format(new Date(s)) : "");
/** Tehran clock time "HH:MM" of an instant. */
export const timeOnly = (s?: string) => (s ? ISO_TIME.format(new Date(s)).replace("24:", "00:") : "");
/** Tehran date + time -> instant string the API accepts. */
export const toInstant = (date: string, time: string) => `${date}T${time || "00:00"}:00${TEHRAN_OFFSET}`;

export const todayISO = () => ISO_DATE.format(new Date());
export const tomorrowISO = () => ISO_DATE.format(new Date(Date.now() + 24 * 3600 * 1000));

/** "2 ساعت و 5 دقیقه" style countdown from seconds. */
export const faDuration = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  const parts = [d && `${faNum(d)} روز`, h && `${faNum(h)} ساعت`, (m || (!d && !h)) && `${faNum(m)} دقیقه`].filter(Boolean);
  return parts.join(" و ");
};

const ND = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });
const NT = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
/** "۱۴۰۴/۰۸/۱۲ • ۱۷:۴۲" — numeric Jalali date + Tehran time. */
export const faNumericDateTime = (s?: string | null) => (s ? `${ND.format(new Date(s))} • ${NT.format(new Date(s))}` : "—");

/** "۳ دقیقه پیش" style relative time. */
export const faAgo = (s?: string | null, now = Date.now()) => {
  if (!s) return "—";
  const sec = Math.max(0, Math.floor((now - new Date(s).getTime()) / 1000));
  if (sec < 45) return "لحظه‌ای پیش";
  const m = Math.floor(sec / 60); if (m < 60) return `${faNum(Math.max(1, m))} دقیقه پیش`;
  const h = Math.floor(m / 60); if (h < 24) return `${faNum(h)} ساعت پیش`;
  const d = Math.floor(h / 24); return `${faNum(d)} روز پیش`;
};
