"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Check, Loader2, ShieldQuestion } from "lucide-react";
import { captchas } from "@/features/captcha/api";
import type { CaptchaChallenge, PendingCaptcha } from "@/features/captcha/types";
import { ApiClientError } from "@/shared/api/client";
import { btn } from "@/shared/ui/styles";
import { Dialog } from "@/shared/ui/Dialog";
import { notify } from "@/shared/ui/notify";

/**
 * Raja shows a picture captcha on the server's browser where nobody can see it. This shows it here:
 * the person picks the tiles and confirms, the server clicks the same tiles and confirms. A rejected
 * answer brings a new challenge, so this keeps showing them until Raja accepts.
 * Mounted once in the app shell: it appears on any page while a reservation waits.
 */
export function CaptchaGate() {
  const { data: pending = [] } = useSWR("captchas", captchas.pending, { refreshInterval: 3000, shouldRetryOnError: false });
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  // Forget dismissals of reservations that are no longer waiting.
  useEffect(() => {
    setDismissed((old) => {
      const alive = new Set(pending.map((p) => p.target_id));
      const next = new Set([...old].filter((id) => alive.has(id)));
      return next.size === old.size ? old : next;
    });
  }, [pending]);

  // The captchas page asks to show the dialog again.
  useEffect(() => {
    const open = (e: Event) => { const id = (e as CustomEvent<string>).detail; setDismissed((old) => { const n = new Set(old); id ? n.delete(id) : n.clear(); return n; }); };
    window.addEventListener("rh:captcha-open", open);
    return () => window.removeEventListener("rh:captcha-open", open);
  }, []);

  const current = pending.find((p) => !dismissed.has(p.target_id));
  const hidden = pending.find((p) => dismissed.has(p.target_id));
  if (current) return <CaptchaDialog key={current.target_id} item={current} onClose={() => setDismissed((s) => new Set(s).add(current.target_id))} />;
  if (hidden) return (
    <button type="button" onClick={() => setDismissed((s) => { const n = new Set(s); n.delete(hidden.target_id); return n; })}
      className="fixed bottom-4 inset-s-4 z-50 flex animate-pulse items-center gap-2 rounded-2xl bg-linear-to-l from-amber-500 to-orange-500 px-4 py-3 text-sm font-bold text-[#1a1030] shadow-lift">
      <ShieldQuestion size={18} /> کپچا منتظر شماست
    </button>
  );
  return null;
}

function CaptchaDialog({ item, onClose }: { item: PendingCaptcha; onClose: () => void }) {
  const [challenge, setChallenge] = useState<CaptchaChallenge | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [debug, setDebug] = useState("");
  const challengeId = useRef<string>("");
  const sentId = useRef<string>("");
  const sentAt = useRef(0);

  // Poll the current challenge. Pictures are only transferred when the challenge changed.
  const refresh = useCallback(async () => {
    try {
      const view = await captchas.view(item.target_id, challengeId.current || undefined);
      setDebug(view.debug ?? "");
      if (view.state === "challenge" && view.challenge) {
        const c = view.challenge;
        if (c.id !== challengeId.current && c.images.length > 0) {
          if (sentId.current && sentId.current !== c.id) notify.warn("پاسخ پذیرفته نشد؛ کپچای جدید آمد");
          challengeId.current = c.id;
          sentId.current = "";
          setChallenge(c);
          setSelected(new Set());
          setVerifying(false);
        } else if (c.id === challengeId.current && sentId.current && Date.now() - sentAt.current > 12_000) {
          // Same challenge is still up long after the answer: it was not taken, let the person try again.
          sentId.current = ""; setSelected(new Set()); setVerifying(false);
          notify.warn("پاسخ پذیرفته نشد؛ دوباره انتخاب کن");
        } else if (c.id === challengeId.current && !sentId.current) {
          setVerifying(false);
        }
      } else if (view.state === "submitted") {
        setVerifying(true);
      }
    } catch { /* the reservation moved on or a poll failed: the pending list closes the dialog */ }
  }, [item.target_id]);

  useEffect(() => {
    let stop = false; let timer: ReturnType<typeof setTimeout>;
    const tick = async () => { await refresh(); if (!stop) timer = setTimeout(tick, 1500); };
    void tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [refresh]);

  const toggle = (i: number) => setSelected((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });
  const submit = async () => {
    if (!challenge) return;
    setSending(true);
    try {
      await captchas.solve(item.target_id, challenge.id, [...selected].sort((a, b) => a - b));
      sentId.current = challenge.id; sentAt.current = Date.now(); setVerifying(true);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 409) notify.warn("کپچا عوض شد؛ دوباره انتخاب کن");
      else notify.error(e instanceof Error ? e.message : "ارسال پاسخ ناموفق بود");
      void refresh();
    } finally { setSending(false); }
  };

  return (
    <Dialog title="حل کپچای رجا" onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-5 sm:p-6">
        <p className="text-sm leading-6 text-slate-500">
          بلیت مسیر <b className="text-slate-800">{item.origin_name} ← {item.destination_name}</b> پیدا شد. کپچا را همین‌جا حل کن؛ همان گزینه‌ها روی مرورگر سرور انتخاب و تایید می‌شوند.
        </p>
        {!challenge ? (
          <div className="grid h-56 place-items-center text-sm text-slate-400"><div><span className="flex items-center gap-2"><Loader2 className="animate-spin" size={18} /> در انتظار کپچای رجا…</span>{debug && <span className="mt-2 block max-w-xs text-center text-xs text-slate-300" dir="ltr">{debug}</span>}</div></div>
        ) : (
          <>
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-center text-base font-extrabold text-amber-900" dir="rtl">{challenge.guide || "تصاویر مناسب را انتخاب کنید"}</p>
            <div className={`grid grid-cols-3 gap-2 ${verifying ? "pointer-events-none opacity-60" : ""}`} dir="ltr">
              {challenge.images.map((src, i) => (
                <button type="button" key={i} onClick={() => toggle(i)} aria-pressed={selected.has(i)} aria-label={`تصویر ${i + 1}`}
                  className={`relative aspect-square overflow-hidden rounded-xl ring-2 transition ${selected.has(i) ? "ring-violet-600" : "ring-transparent hover:ring-slate-300"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" draggable={false} />
                  {selected.has(i) && <span className="absolute inset-0 grid place-items-center bg-violet-600/30"><span className="grid h-8 w-8 place-items-center rounded-full bg-violet-600 text-[#fff]"><Check size={18} /></span></span>}
                </button>))}
            </div>
            <button type="button" className={btn + " w-full py-3"} disabled={sending || verifying} onClick={submit}>
              {sending || verifying ? <><Loader2 className="animate-spin" size={16} /> در حال بررسی توسط رجا…</> : "تایید"}
            </button>
            <p className="text-center text-xs text-slate-400">اگر رجا پاسخ را قبول نکند، کپچای جدید همین‌جا نمایش داده می‌شود.</p>
          </>)}
      </div>
    </Dialog>
  );
}
