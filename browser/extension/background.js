const RAJA_HOSTS = new Set(["raja.ir", "www.raja.ir", "hostservice.raja.ir"]);

function assertRajaURL(raw) {
  const u = new URL(raw);
  if (u.protocol !== "https:" || !(u.hostname === "raja.ir" || u.hostname.endsWith(".raja.ir"))) {
    throw new Error("لینک پرداخت معتبر رجا نیست.");
  }
  return u;
}

function cookieDetails(cookie) {
  const host = cookie.domain.replace(/^\./, "");
  const out = {
    url: `https://${host}${cookie.path || "/"}`, name: cookie.name, value: cookie.value,
    path: cookie.path || "/", secure: cookie.secure, httpOnly: cookie.httpOnly,
    sameSite: ({ Strict: "strict", Lax: "lax", None: "no_restriction" })[cookie.sameSite] || "lax"
  };
  if (cookie.domain.startsWith(".")) out.domain = cookie.domain;
  if (cookie.expires > 0) out.expirationDate = cookie.expires;
  return out;
}

function waitForComplete(tabId, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { cleanup(); reject(new Error("بارگذاری صفحهٔ رجا بیش از حد طول کشید.")); }, timeoutMs);
    const listener = (id, info) => { if (id === tabId && info.status === "complete") { cleanup(); resolve(); } };
    const cleanup = () => { clearTimeout(timeout); chrome.tabs.onUpdated.removeListener(listener); };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function navigateAndWait(tabId, url) {
  const waiting = waitForComplete(tabId);
  await chrome.tabs.update(tabId, { url });
  await waiting;
}

async function importAndOpen(payload) {
  const paymentURL = assertRajaURL(payload.payment_url);
  const state = payload.storage_state;
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) throw new Error("اطلاعات سشن ناقص است.");

  for (const cookie of state.cookies) {
    const domain = cookie.domain.replace(/^\./, "");
    if (!(domain === "raja.ir" || domain.endsWith(".raja.ir"))) continue;
    await chrome.cookies.set(cookieDetails(cookie));
  }

  const tab = await chrome.tabs.create({ url: "about:blank" });
  if (tab.id == null) throw new Error("باز کردن تب Chrome ممکن نشد.");
  const tabId = tab.id;
  try {
    const origins = state.origins.filter(item => {
      try { const u = new URL(item.origin); return u.protocol === "https:" && (u.hostname === "raja.ir" || u.hostname.endsWith(".raja.ir")); }
      catch { return false; }
    });
    for (const item of origins) {
      const origin = new URL(item.origin).origin;
      await navigateAndWait(tabId, origin + "/");
      await chrome.scripting.executeScript({
        target: { tabId }, args: [item.localStorage || []],
        func: entries => { for (const entry of entries) localStorage.setItem(entry.name, entry.value); }
      });
    }
    await navigateAndWait(tabId, paymentURL.href);
  } catch (error) {
    // Leave the tab open for diagnosis; never print cookie/session values.
    throw error;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "RAILHUNTER_PAYMENT_REQUEST") return;
  (async () => {
    const targetID = String(message.targetID || "");
    const requestId = String(message.requestId || "");
    const appOrigin = new URL(String(message.appOrigin || ""));
    if (!sender.tab?.url || new URL(sender.tab.url).origin !== appOrigin.origin) throw new Error("مبدأ درخواست معتبر نیست.");
    if (!targetID || !/^[0-9a-f-]{36}$/i.test(targetID) || !requestId) throw new Error("شناسهٔ تارگت معتبر نیست.");

    const base = `${appOrigin.origin}/api/proxy/api/v1/targets/${encodeURIComponent(targetID)}/payment-handoff`;
    const response = await fetch(base, { credentials: "include", cache: "no-store" });
    if (!response.ok) {
      if (response.status === 404) throw new Error("اطلاعات انتقال سشن آماده یا منقضی شده نیست؛ رزرو را دوباره بررسی کن.");
      if (response.status === 401) throw new Error("نشست RailHunter منقضی شده؛ دوباره وارد شو.");
      throw new Error(`دریافت اطلاعات رزرو ناموفق بود (${response.status}).`);
    }
    const payload = await response.json();
    await importAndOpen(payload);

    // Keep the handoff reusable until its server-enforced ten-minute expiry.
    // The completion endpoint only validates that the reservation is still live.
    await fetch(`${base}/complete`, { method: "POST", credentials: "include", cache: "no-store" });
    sendResponse({ ok: true, requestId });
  })().catch(error => sendResponse({ ok: false, error: error?.message || "خطای نامشخص" }));
  return true;
});
