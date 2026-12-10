// Runs only on configured RailHunter origins. The page may request a handoff,
// but the extension itself fetches the sensitive payload using the site's
// HttpOnly auth cookie; the payload is never posted into page JavaScript.
window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const data = event.data;
  if (data?.type !== "RAILHUNTER_PAYMENT_REQUEST") return;
  if (typeof data.targetID !== "string" || typeof data.requestId !== "string") return;
  chrome.runtime.sendMessage({
    type: "RAILHUNTER_PAYMENT_REQUEST",
    targetID: data.targetID,
    requestId: data.requestId,
    appOrigin: window.location.origin
  }, (response) => {
    const error = chrome.runtime.lastError;
    window.postMessage({
      type: "RAILHUNTER_PAYMENT_RESULT",
      requestId: data.requestId,
      ok: !error && !!response?.ok,
      error: error?.message || response?.error
    }, window.location.origin);
  });
});
