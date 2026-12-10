import type { BrowserContext, Locator, Page } from "playwright";
import { sleep, waitFor } from "../util.js";

/** The ArCaptcha "من ربات نیستم" checkbox shown after the green payment button. */
export const CAPTCHA_CHECKBOX_SELECTOR = "#arc-checkbox";
/** The bank list page that follows the captcha. */
export const BANK_ITEM_SELECTOR = ".banklist .DivBank";

/** How long a clicked bank gets to open its payment page before the next is tried. */
export const timing = {
  gatewayWaitMs: 20_000,
  /** After a page leaves raja.ir the redirect chain may still be running. */
  gatewaySettleMs: 1_500,
};

function hostOf(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

const isRajaHost = (host: string) => host === "raja.ir" || host.endsWith(".raja.ir");

/** True when the page left raja.ir, i.e. it reached a bank gateway. */
export function isPaymentURL(rawUrl: string): boolean {
  const host = hostOf(rawUrl);
  return host !== null && !isRajaHost(host);
}

export function isRajaURL(rawUrl: string): boolean {
  const host = hostOf(rawUrl);
  return host !== null && isRajaHost(host);
}

/**
 * Returns the visible captcha checkbox, looking in the page and in all of its
 * frames (the widget is usually an iframe). Each frame is asked on its own:
 * Playwright does not allow frame locators inside a combined locator.
 */
export async function findCaptchaCheckbox(page: Page): Promise<Locator | null> {
  for (const frame of page.frames()) {
    const checkbox = frame.locator(CAPTCHA_CHECKBOX_SELECTOR).first();
    if (await checkbox.isVisible().catch(() => false)) return checkbox;
  }
  return null;
}

/*
 * Ticking the captcha checkbox is left to a person (see reserve.ts). The click
 * is kept here, switched off, in case it is ever wanted again:
 *
 * export async function clickNotRobot(page: Page, timeoutMs = 15_000): Promise<void> {
 *   const found = await waitFor(async () => (await findCaptchaCheckbox(page)) !== null, timeoutMs);
 *   if (!found) throw new Error("wait for captcha checkbox: not found");
 *   await (await findCaptchaCheckbox(page))!.click({ timeout: 5000 });
 * }
 */

/** Waits until the bank list is shown (or the page has already moved on to a gateway). */
export async function waitForBankList(page: Page, timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
  return waitFor(
    async () => {
      if (page.isClosed()) throw new Error("browser page was closed");
      if (isPaymentURL(page.url())) return true;
      return (await page.locator(BANK_ITEM_SELECTOR).count()) > 0;
    },
    timeoutMs,
    signal,
  );
}

export interface Gateway {
  page: Page;
  url: string;
}

/**
 * Clicks the banks one by one (first to last) until one of them leads to a
 * page outside raja.ir, and returns that page with its URL.
 */
export async function selectBank(context: BrowserContext, page: Page, signal?: AbortSignal): Promise<Gateway> {
  if (isPaymentURL(page.url())) return { page, url: page.url() };

  const banks = page.locator(BANK_ITEM_SELECTOR);
  const count = await banks.count();
  if (count === 0) throw new Error("no bank gateway on the page");

  for (let i = 0; i < count; i++) {
    if (signal?.aborted) throw new Error("aborted");

    try {
      await banks.nth(i).click({ timeout: 5000 });
    } catch {
      continue; // this bank cannot be clicked, try the next one
    }

    const gateway = await waitForGatewayPage(context, timing.gatewayWaitMs, signal);
    if (gateway) return gateway;
    if (page.isClosed()) throw new Error("browser page was closed");

    // Back on the bank list for the next attempt.
    if (!(await waitForBankList(page, 20_000, signal))) throw new Error("bank list is gone");
  }

  throw new Error("none of the bank gateways opened");
}

/** Waits for any page of the session (this tab or a new one) to leave raja.ir. */
async function waitForGatewayPage(
  context: BrowserContext,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Gateway | null> {
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const pages = context.pages();
    if (pages.length === 0) throw new Error("browser page was closed");

    for (const page of pages) {
      if (page.isClosed() || !isPaymentURL(page.url())) continue;

      // Let a redirect chain finish, then take the URL it ended on.
      await sleep(timing.gatewaySettleMs, signal);
      let url = page.url();
      if (!page.isClosed() && isPaymentURL(page.url())) url = page.url();
      return { page, url };
    }

    if (Date.now() >= deadline) return null;
    await sleep(300, signal);
  }
}
