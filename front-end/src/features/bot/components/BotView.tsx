"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { Power, PowerOff, Timer } from "lucide-react";
import { bot } from "@/features/bot/api";
import { faDateTime, faDuration, timeOnly, toInstant, todayISO } from "@/shared/lib/format";
import { btn, btn2, card, ErrorState, inp, JalaliDate, notify, PageHeader, Skeleton, useConfirm } from "@/shared/ui";

const QUICK = [[30, "۳۰ دقیقه"], [60, "۱ ساعت"], [180, "۳ ساعت"], [360, "۶ ساعت"], [720, "۱۲ ساعت"], [1440, "۲۴ ساعت"]] as const;

/** Bot-wide shutdown timer (admin). When the time is reached the bot stops planning new jobs; a reservation already in progress is not killed. */
export function BotView() {
  const { data: st, error: loadErr, mutate } = useSWR("bot", bot.get, { refreshInterval: 15_000, keepPreviousData: true });
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayISO()); const [time, setTime] = useState(timeOnly(new Date(Date.now() + 3600_000).toISOString()));

  // local countdown between refreshes
  const [tick, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const remaining = st?.shutdown_at ? Math.max(0, (new Date(st.shutdown_at).getTime() - Date.now()) / 1000) : null;
  void tick;

  const apply = async (b: Parameters<typeof bot.set>[0], ok: string, confirmOpts?: Parameters<typeof confirm>[0]) => {
    if (confirmOpts && !(await confirm(confirmOpts))) return;
    setBusy(true);
    try { await mutate(bot.set(b), { revalidate: false }); notify.success(ok); } catch (e: any) { notify.error(e.message); } finally { setBusy(false); }
  };
  const timerOff = !!st?.shutdown_at && (remaining ?? 0) <= 0;
  const running = st ? (!timerOff && st.off_reason !== "daily") : null;
  const [dOff, setDOff] = useState("23:00"); const [dOn, setDOn] = useState("06:00");
  useEffect(() => { if (st?.daily_off_time) { setDOff(st.daily_off_time); setDOn(st.daily_on_time); } }, [st?.daily_off_time, st?.daily_on_time]);

  return (
    <>
      <PageHeader title="تایمر خاموشی ربات" subtitle="زمانی که ربات به‌طور سراسری خاموش می‌شود؛ بعد از آن هیچ جستجو و رزرو جدیدی شروع نمی‌شود" />
      {loadErr && !st && <ErrorState message={loadErr.message} onRetry={() => mutate()} />}
      {!st && !loadErr && <Skeleton className="h-28" />}
      {st && <>
      <section className={card + " flex flex-wrap items-center gap-4 p-5"}>
        <div className={`grid h-14 w-14 place-items-center rounded-2xl ${running ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"}`}>{running ? <Power /> : <PowerOff />}</div>
        <div className="space-y-1">
          <div className="text-xl font-extrabold">{running === null ? "…" : running ? "ربات روشن است" : "ربات خاموش است"}</div>
          <div className="text-sm text-slate-500">
            {timerOff ? `از ${faDateTime(st!.shutdown_at)} خاموش است. برای روشن کردن، تایمر را حذف یا زمان جدید تنظیم کنید.`
              : st?.off_reason === "daily" ? `طبق برنامهٔ روزانه خاموش است؛ ${faDateTime(st.next_change_at)} خودکار روشن می‌شود.`
              : st?.shutdown_at ? `خاموشی در ${faDateTime(st.shutdown_at)} — ${faDuration(remaining ?? 0)} دیگر`
              : "تایمر یک‌باره‌ای تنظیم نشده."}
            {running && st?.next_change_at && <span className="block">خاموشی روزانهٔ بعدی: {faDateTime(st.next_change_at)}</span>}
          </div>
        </div>
        {st?.shutdown_at && <button className={btn2 + " ms-auto"} disabled={busy} onClick={() => apply({ clear: true }, timerOff ? "ربات روشن شد" : "تایمر حذف شد")}>{timerOff ? "روشن کردن ربات" : "حذف تایمر"}</button>}
      </section>

      <section className={card + " space-y-3.5 p-5"}>
        <h2 className="font-extrabold">خاموشی روزانه (هر روز، به وقت تهران)</h2>
        <p className="text-sm text-slate-500">ربات هر روز از ساعت «خاموشی» تا ساعت «روشن شدن» کار نمی‌کند؛ بازه می‌تواند از نیمه‌شب رد شود (مثلاً ۲۳:۰۰ تا ۰۶:۰۰).</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 text-sm font-medium text-slate-600">خاموش شدن در ساعت<input type="time" dir="ltr" className={inp} value={dOff} onChange={(e) => setDOff(e.target.value)} /></label>
          <label className="space-y-1.5 text-sm font-medium text-slate-600">روشن شدن در ساعت<input type="time" dir="ltr" className={inp} value={dOn} onChange={(e) => setDOn(e.target.value)} /></label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} disabled={busy || !dOff || !dOn || dOff === dOn} onClick={() => apply({ daily_off_time: dOff, daily_on_time: dOn }, "خاموشی روزانه ذخیره شد")}>ذخیرهٔ خاموشی روزانه</button>
          {st?.daily_off_time && <button className={btn2 + " text-red-600"} disabled={busy} onClick={() => apply({ clear_daily: true }, "خاموشی روزانه حذف شد")}>حذف خاموشی روزانه</button>}
          {st?.daily_off_time && <span className="text-xs text-slate-500">فعال: {st.daily_off_time} تا {st.daily_on_time}</span>}
        </div>
      </section>

      <section className={card + " space-y-3.5 p-5"}>
        <h2 className="flex items-center gap-2 font-extrabold"><Timer size={18} />خاموشی یک‌باره بعد از…</h2>
        <div className="flex flex-wrap gap-2">{QUICK.map(([m, l]) => <button key={m} className={btn2} disabled={busy} onClick={() => apply({ shutdown_in_minutes: m }, "تایمر خاموشی تنظیم شد")}>{l}</button>)}</div>
      </section>

      <section className={card + " space-y-3.5 p-5"}>
        <h2 className="font-extrabold">خاموشی یک‌باره در زمان مشخص (به وقت تهران)</h2>
        <JalaliDate value={date} min={todayISO()} onChange={setDate} />
        <input type="time" dir="ltr" className={inp} value={time} onChange={(e) => setTime(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <button className={btn} disabled={busy || !date || !time} onClick={() => apply({ shutdown_at: toInstant(date, time) }, "تایمر خاموشی تنظیم شد")}>تنظیم تایمر</button>
          <button className={btn2 + " text-red-600! border-red-200! hover:bg-red-50! "} disabled={busy} onClick={() => apply({ shutdown_in_minutes: 0 }, "ربات خاموش شد", { title: "خاموش کردن ربات؟", message: "هیچ جستجو و رزرو جدیدی شروع نمی‌شود؛ رزرو در حال انجام قطع نمی‌شود.", confirmLabel: "خاموش کن", danger: true })}>خاموش کردن همین الان</button>
        </div>
      </section>
      </>}
    </>
  );
}
