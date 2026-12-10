import { ChevronDown } from "lucide-react";
import { card, PageHeader } from "@/shared/ui";

const FAQ: [string, string][] = [
  ["چطور یک تارگت بسازم؟", "از داشبورد یا صفحهٔ تارگت‌ها روی «افزودن تارگت» بزن، مبدأ و مقصد و بازهٔ زمانی سفر را انتخاب کن و مسافران را اضافه کن. شکار بلیت بلافاصله (یا در زمانی که تعیین کرده‌ای) شروع می‌شود."],
  ["بعد از پیدا شدن بلیت چه کار کنم؟", "اگر رجا کپچا بخواهد، در بخش «کپچاها» (یا پنجرهٔ شناور) آن را حل کن. بعد از رزرو، ده دقیقه فرصت داری در بخش «پرداخت‌ها» پرداخت را کامل کنی."],
  ["پرداخت چطور انجام می‌شود؟", "دکمهٔ «پرداخت» اطلاعات رزرو را از طریق افزونهٔ RailHunter به Chrome می‌برد. صفحهٔ رجا را بررسی کن و بانک را خودت انتخاب کن."],
  ["تفاوت وضعیت‌ها چیست؟", "«فعال» یعنی در حال شکار، «زمان‌بندی شده» یعنی هنوز شروع نشده، «رزرو شده» یعنی بلیت نگه داشته شده و منتظر پرداخت است، «تکمیل شده» یعنی پرداخت انجام شده و «متوقف» یعنی شکار را موقتاً نگه داشته‌ای."],
  ["اگر وضعیت سیستم قرمز بود؟", "در «تنظیمات ← وضعیت سرویس» جزئیات health و ready را ببین. اگر مشکل از اتصال به سرور بود، چند لحظه بعد دوباره امتحان کن."],
];

export function HelpView() {
  return (
    <>
      <PageHeader title="راهنما" subtitle="پاسخ سؤال‌های رایج دربارهٔ کار با ریل‌هانتر" />
      <div className="space-y-3">
        {FAQ.map(([q, a]) => (
          <details key={q} className={`${card} group p-5 open:border-indigo-300/40`}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-extrabold text-slate-900 [&::-webkit-details-marker]:hidden">{q}<ChevronDown size={20} className="shrink-0 text-slate-400 transition group-open:rotate-180" /></summary>
            <p className="mt-3 text-sm leading-8 text-slate-600">{a}</p>
          </details>))}
      </div>
    </>
  );
}
