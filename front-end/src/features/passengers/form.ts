import type { Field } from "@/shared/ui";
import type { Passenger, PassengerPayload, SavedPassenger } from "@/features/passengers/types";
import { dateOnly } from "@/shared/lib/format";
import { isValidNationalId, normalizeDigits } from "@/shared/lib/validators";

export const PASSENGER_OPTIONS = [
  { value: "NORMAL", label: "مسافرین عادی" },
  { value: "MALE", label: "ویژه برادران" },
  { value: "FEMALE", label: "ویژه خواهران" },
];
// A passenger needs an ID and a birth date. The name is optional for Iranians (typed into Raja only when it leaves the boxes empty) and required for foreign nationals, who give a passport / foreign number.
export const passengerFields = (saved: SavedPassenger[] = []): Field[] => [
  { name: "pick", label: "انتخاب از مسافران قبلی", type: "pick", picks: saved.map((s) => ({ label: savedLabel(s), values: savedValues(s) })), showIf: () => saved.length > 0, optional: true },
  { name: "national_id", label: "کد ملی (۱۰ رقم) یا شماره گذرنامه / اتباع", ltr: true },
  { name: "birth_date", label: "تاریخ تولد", type: "jdate", past: true },
  { name: "is_foreign", label: "از اتباع خارجی هستم", type: "checkbox" },
  { name: "first_name", label: "نام (برای اتباع الزامی)", optional: true },
  { name: "last_name", label: "نام خانوادگی (برای اتباع الزامی)", optional: true },
];
const savedValues = (s: SavedPassenger) => ({ national_id: s.NationalID, birth_date: dateOnly(s.BirthDate), is_foreign: s.IsForeign, first_name: s.FirstName ?? "", last_name: s.LastName ?? "" });
const savedLabel = (s: SavedPassenger) => `${s.FirstName ? `${s.FirstName} ${s.LastName ?? ""} · ` : ""}${s.NationalID} · ${new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", calendar: "persian" }).format(new Date(s.BirthDate))}`;
export const DEFAULT_PASSENGER = { national_id: "", birth_date: "", is_foreign: false, first_name: "", last_name: "" };
/** Same person ⇒ same key: Latin digits, no spaces/dashes, upper case (mirrors the backend). */
export const passengerKey = (id: unknown) => normalizeDigits(String(id ?? "")).replace(/[\s\-\u200c]/g, "").toUpperCase();
const PERSIAN_NAME = /^[\u0600-\u06FF\s]{2,}$/;
/** Returns an error text when two passengers share an ID number. */
export const duplicatePassenger = (list: { national_id?: unknown }[]) => {
  const seen = new Set<string>();
  for (const p of list) { const k = passengerKey(p.national_id); if (!k) continue; if (seen.has(k)) return "این مسافر دو بار اضافه شده است (کد ملی یا گذرنامه تکراری)"; seen.add(k); }
  return null;
};
export const validatePassenger = (v: any) => {
  const id = normalizeDigits(String(v.national_id ?? "").trim());
  if (v.is_foreign ? !id : !isValidNationalId(id)) return v.is_foreign ? "شماره گذرنامه / اتباع را وارد کنید" : "کد ملی نامعتبر است";
  const first = String(v.first_name ?? "").trim(), last = String(v.last_name ?? "").trim();
  if (v.is_foreign) { if (!first || !last) return "نام و نام خانوادگی اتباع را وارد کنید"; }
  else if (first || last) {
    // optional for Iranians, but when given Raja wants both, in Persian letters (at least 2)
    if (!first || !last) return "نام و نام خانوادگی را با هم وارد کنید (یا هر دو را خالی بگذارید)";
    if (!(PERSIAN_NAME.test(first) && PERSIAN_NAME.test(last))) return "نام و نام خانوادگی را فارسی و حداقل ۲ حرف وارد کنید";
  }
  return !v.birth_date ? "تاریخ تولد را وارد کنید" : null;
};
export const toFormValues = (p: Passenger) => ({ national_id: p.NationalID, birth_date: dateOnly(p.BirthDate), is_foreign: p.IsForeign, first_name: p.FirstName ?? "", last_name: p.LastName ?? "" });
export const toPayload = (v: any): PassengerPayload => ({
  national_id: passengerKey(v.national_id),
  birth_date: v.birth_date,
  is_foreign: !!v.is_foreign,
  first_name: String(v.first_name ?? "").trim(),
  last_name: String(v.last_name ?? "").trim(),
});
