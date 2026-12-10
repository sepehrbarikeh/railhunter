
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  LogIn,
  Radar,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { auth } from "@/features/auth/api";
import { normalizeDigits } from "@/shared/lib/validators";
import { clearSession } from "@/shared/lib/session";
import { TrainIllustration } from "./TrainIllustration";
import { Logo } from "@/widgets/layout/Logo";

export function LoginView() {
  const router = useRouter();

  const [form, setForm] = useState({ phone: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const phone = normalizeDigits(form.phone.trim());

    if (!/^09\d{9}$/.test(phone)) {
      setError("شماره موبایل معتبر نیست؛ مثال: 09123456789");
      return;
    }

    setBusy(true);

    try {
      await auth.login({ phone, password: form.password });
      await clearSession();
      router.push("/dashboard");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "ورود ناموفق بود.");
    } finally {
      setBusy(false);
    }
  }

  const features = [
    { icon: Radar, title: "پایش هوشمند", desc: "بررسی تارگت‌ها" },
    { icon: Zap, title: "پیگیری سریع", desc: "بررسی موجودی بلیت" },
    { icon: ShieldCheck, title: "حساب امن", desc: "ورود محافظت‌شده" },
  ];

  return (
    <main
      dir="rtl"
      className="relative isolate min-h-dvh overflow-x-hidden bg-slate-50 text-slate-800 lg:h-dvh lg:min-h-0 lg:overflow-hidden"
    >
      {/* Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-indigo-400/9 blur-[110px]" />
        <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-violet-500/15 blur-[110px]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(15,118,130,.3) 1px, transparent 1px), linear-gradient(90deg, rgba(15,118,130,.3) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      <div className="mx-auto grid min-h-dvh w-full max-w-[1600px] grid-cols-1 lg:h-full lg:min-h-0 lg:grid-cols-2">
        {/* Left panel */}
        <section className="relative hidden min-h-0 flex-col justify-between overflow-hidden border-l border-slate-200 px-8 py-7 lg:flex xl:px-14 xl:py-8">
          <header className="flex shrink-0 items-center justify-between">
            <Logo dark />
            <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              دستیار هوشمند سفر
            </span>
          </header>

          <div className="flex min-h-0 flex-1 flex-col justify-center py-5">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-indigo-300/20 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
              <Sparkles size={15} />
              سفر هوشمند، بدون انتظار
            </div>

            <h1 className="text-4xl font-black leading-[1.45] tracking-tight xl:text-5xl">
              بلیت مناسب تو،
              <br />
              <span className="bg-linear-to-l from-indigo-700 via-indigo-600 to-sky-600 bg-clip-text text-transparent">
                در زمان مناسب.
              </span>
            </h1>

            <p className="mt-4 max-w-md text-sm leading-7 text-slate-400 xl:text-base">
              تارگت بساز، مسافران را مدیریت کن و پایش بلیت‌ها را به RailHunter
              بسپار. هوشمندانه‌تر سفر کن.
            </p>

            <div className="my-4 w-full max-w-105">
              <TrainIllustration />
            </div>

            <div className="grid grid-cols-3 gap-2 xl:gap-3">
              {features.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-indigo-300/20 xl:p-4"
                >
                  <Icon size={19} className="text-indigo-600" />
                  <p className="mt-2 text-xs font-bold text-slate-900 xl:text-sm">
                    {title}
                  </p>
                  <p className="mt-1 text-[10px] leading-5 text-slate-500 xl:text-xs">
                    {desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <footer className="shrink-0 pt-2 text-xs text-slate-500">
            RailHunter · سفر، هوشمندتر از همیشه
          </footer>
        </section>

        {/* Login panel */}
        <section className="flex min-h-dvh items-center justify-center px-5 py-8 sm:px-8 lg:min-h-0 lg:overflow-y-auto lg:px-10 lg:py-6 xl:px-14">
          <div className="my-auto w-full max-w-105 py-2">
            <div className="mb-8 flex items-center justify-between lg:hidden">
              <Logo dark />
              <span className="text-xs text-slate-400">RailHunter</span>
            </div>

            <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-300/20 bg-indigo-50">
              <LogIn size={25} className="text-indigo-600" />
            </div>

            <p className="mb-2 text-sm font-medium text-indigo-600">
              خوش برگشتی!
            </p>

            <h2 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
              وارد حسابت شو
            </h2>

            <p className="mt-3 mb-7 text-sm leading-7 text-slate-400">
              برای مدیریت سفرها و مشاهده تارگت‌ها وارد حساب خودت شو.
            </p>

            <form onSubmit={submit} className="space-y-4">
              <div>
                <label
                  htmlFor="phone"
                  className="mb-2 block text-sm font-semibold text-slate-800"
                >
                  شماره موبایل
                </label>

                <input
                  id="phone"
                  dir="ltr"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09123456789"
                  maxLength={11}
                  required
                  value={form.phone}
                  onChange={(e) => {
                    setForm({ ...form, phone: e.target.value });
                    setError("");
                  }}
                  className="h-14 w-full rounded-2xl border border-slate-200 bg-white px-4 text-left text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-300/60 focus:ring-4 focus:ring-indigo-300/[0.07]"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-slate-800"
                >
                  رمز عبور
                </label>

                <div className="relative">
                  <input
                    id="password"
                    dir="ltr"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="رمز عبور خود را وارد کنید"
                    required
                    value={form.password}
                    onChange={(e) => {
                      setForm({ ...form, password: e.target.value });
                      setError("");
                    }}
                    className="h-14 w-full placeholder:text-end rounded-2xl border border-slate-200 bg-white px-4 pl-12 text-left text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-300/60 focus:ring-4 focus:ring-indigo-300/[0.07]"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "پنهان کردن رمز" : "نمایش رمز"}
                    className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-400/20 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="group flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-linear-to-l from-indigo-600 via-indigo-600 to-indigo-500 font-extrabold text-[#fff] shadow-lg shadow-indigo-500/20 transition hover:-translate-y-0.5 hover:shadow-indigo-400/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#fff]/40 border-t-[#fff]" />
                    در حال ورود...
                  </>
                ) : (
                  <>
                    ورود به حساب
                    <ArrowLeft
                      size={18}
                      className="transition-transform group-hover:-translate-x-1"
                    />
                  </>
                )}
              </button>
            </form>
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <LockKeyhole size={17} />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-800">
                  ورود امن به حساب
                </p>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  اطلاعات حساب خود را فقط در صفحه رسمی RailHunter وارد کنید.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-500">
              <CheckCircle2 size={14} className="text-emerald-400" />
              مدیریت هوشمند سفرها
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
