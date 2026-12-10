import { notify } from "@/shared/ui/notify";

/** Asks the RailHunter Chrome extension (via window.postMessage) to open the payment page. Result is reported with toasts. */
export function openPayment(targetID: string) {
  const requestId = `${targetID}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  let completed = false;
  const onMessage = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data;
    if (data?.type !== "RAILHUNTER_PAYMENT_RESULT" || data?.requestId !== requestId) return;
    completed = true;
    if (data.ok) notify.success("اطلاعات رزرو به Chrome منتقل شد. صفحهٔ رجا را بررسی کن و بانک را خودت انتخاب کن.");
    else notify.error(data.error || "افزونهٔ RailHunter پاسخ نداد. نصب و فعال بودن افزونه را بررسی کن.");
  };
  window.addEventListener("message", onMessage);
  window.postMessage({ type: "RAILHUNTER_PAYMENT_REQUEST", targetID, requestId }, window.location.origin);
  window.setTimeout(() => {
    window.removeEventListener("message", onMessage);
    if (!completed) notify.error("پاسخی از افزونه دریافت نشد. نصب بودن افزونه و تنظیم دامنهٔ RailHunter در manifest.json را بررسی کن.");
  }, 20_000);
}
