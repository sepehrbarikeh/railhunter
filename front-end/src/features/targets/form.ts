import type { Field } from "@/shared/ui";
import type { Company } from "@/features/companies/types";
import type { Target, TargetCreatePayload, TargetPayload } from "@/features/targets/types";
import { dateOnly, timeOnly, toInstant, todayISO } from "@/shared/lib/format";
import { PRICE, WAGON_OPTIONS } from "./constants";
import type { StationsState } from "@/features/stations/hooks";
import type { SavedPassenger } from "@/features/passengers/types";
import { DEFAULT_PASSENGER, PASSENGER_OPTIONS, duplicatePassenger, passengerFields, toPayload as passengerPayload, validatePassenger } from "@/features/passengers/form";

// One travel date plus a time-of-day window (Tehran): date+from_time -> date+to_time.
export const defaultTarget = () => ({
  start_date: "", start_time: "", date: todayISO(), from_time: "00:00", to_time: "23:59",
  passenger_type: "NORMAL", max_price: 0, charter_coupe: false, company_ids: [] as string[], wagon_types: [] as string[], passengers: [{ ...DEFAULT_PASSENGER }],
});

export const targetFields = (cos: Company[], st: Pick<StationsState, "list" | "status" | "retry">, create: boolean, schedulable = create, saved: SavedPassenger[] = []): Field[] => {
  const names = st.list.map((s) => s.name);
  const hint: Field["hint"] = st.status === "loading" ? { text: "در حال دریافت ایستگاه‌ها… (می‌توانی نام را دستی هم بنویسی)" }
    : st.status === "error" ? { text: "دریافت ایستگاه‌ها ناموفق بود. نام را دستی بنویس یا دوباره تلاش کن.", tone: "error", action: { label: "تلاش مجدد", onClick: st.retry } } : undefined;
  return [
    { name: "origin_name", label: "مبدأ", list: names, hint }, { name: "destination_name", label: "مقصد", list: names },
    ...(schedulable ? [
      { name: "start_date", label: "شروع شکار از تاریخ (اختیاری؛ خالی = همین الان)", type: "jdate", min: todayISO(), optional: true } as Field,
      { name: "start_time", label: "شروع شکار از ساعت (به وقت تهران)", type: "time", ltr: true, optional: true } as Field,
    ] : []),
    { name: "date", label: "تاریخ سفر", type: "jdate", min: todayISO() },
    { name: "from_time", label: "از ساعت (به وقت تهران)", type: "time", ltr: true },
    { name: "to_time", label: "تا ساعت (به وقت تهران)", type: "time", ltr: true },
    { name: "passenger_type", label: "نوع بلیط", options: PASSENGER_OPTIONS },
    { name: "wagon_types", label: "نوع واگن (چند مورد قابل انتخاب؛ بدون انتخاب = همه)", type: "checks", options: WAGON_OPTIONS },
    { name: "max_price", label: "حداکثر قیمت", type: "range", max: PRICE.max, step: PRICE.step, unit: PRICE.unit },
    { name: "charter_coupe", label: "کوپه دربست", type: "checkbox" },
    { name: "company_ids", label: "شرکت‌های حمل‌ونقل (بدون انتخاب = همه)", multi: true, options: cos.map((c) => ({ value: c.ID, label: c.Name })) },
    ...(create ? [{ name: "passengers", label: "مسافران", type: "rows", sub: passengerFields(saved), rowDefault: DEFAULT_PASSENGER }] : []),
  ];
};

export const toFormValues = (t: Target) => ({
  origin_name: t.OriginName, destination_name: t.DestinationName,
  start_date: t.StartAt ? dateOnly(t.StartAt) : "", start_time: t.StartAt ? timeOnly(t.StartAt) : "",
  date: dateOnly(t.SearchFrom), from_time: timeOnly(t.SearchFrom), to_time: timeOnly(t.SearchTo),
  passenger_type: t.PassengerType, max_price: t.MaxPrice, charter_coupe: t.CharterCoupe,
  company_ids: [...(t.CompanyIDs ?? [])], wagon_types: [...(t.WagonTypes ?? [])],
});

export const validateTarget = (v: any) => {
  const from = new Date(toInstant(v.date, v.from_time)).getTime();
  const to = new Date(toInstant(v.date, v.to_time)).getTime();
  if (!v.from_time || !v.to_time) return "ساعت شروع و پایان را وارد کنید";
  if (!(to > from)) return "ساعت پایان باید بعد از ساعت شروع باشد";
  if (!(to > Date.now())) return "زمان پایان باید در آینده باشد";
  if (v.start_date) {
    const start = new Date(toInstant(v.start_date, v.start_time || "00:00")).getTime();
    if (!(start > Date.now())) return "زمان شروع شکار باید در آینده باشد";
    if (!(start < to)) return "زمان شروع شکار باید قبل از پایان ساعت سفر باشد";
  }
  for (const p of v.passengers ?? []) { const e = validatePassenger(p); if (e) return e; }
  { const dup = duplicatePassenger(v.passengers ?? []); if (dup) return dup; }
  return null;
};

export const toPayload = (v: any): TargetPayload => ({
  origin_name: v.origin_name.trim(), destination_name: v.destination_name.trim(),
  search_from: toInstant(v.date, v.from_time), search_to: toInstant(v.date, v.to_time),
  start_at: v.start_date ? toInstant(v.start_date, v.start_time || "00:00") : "",
  passenger_type: v.passenger_type, charter_coupe: !!v.charter_coupe, max_price: Number(v.max_price || 0), company_ids: v.company_ids ?? [],
  wagon_types: (v.wagon_types ?? []) as string[], // [] clears the filter when editing
});
export const toCreatePayload = (v: any): TargetCreatePayload => ({ ...toPayload(v), passengers: v.passengers.map(passengerPayload) });
