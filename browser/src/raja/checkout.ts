import type { Locator, Page } from "playwright";
import { normalizeDigits, sleep } from "../util.js";
import { REGISTRATION_FORM_SELECTOR } from "./passengers.js";
import { findChallengeFrame } from "./captchaRelay.js";
import { findCaptchaCheckbox, BANK_ITEM_SELECTOR, isPaymentURL } from "./payment.js";
import type { TrainRef } from "./train.js";

/** After the reserve click Raja shows "ادامه خرید" or goes straight to the form. */
export async function continueReservation(page: Page): Promise<void> {
  const form = page.locator(REGISTRATION_FORM_SELECTOR).first();
  const continueButton = page.locator('button:has-text("ادامه خرید")').first();

  await form.or(continueButton).first().waitFor();
  if (await form.isVisible()) return;

  await continueButton.click();
  await form.waitFor();
}

export async function fillContact(page: Page, phone: string): Promise<void> {
  if (!phone) throw new Error("contact phone is empty");
  await page.locator("input.phonenumber").fill(phone);
}

/**
 * Ticks the "information is correct" checkbox. It is found through the link to
 * the rules page inside its label, so the page's other (hidden) checkboxes and
 * radios are never touched.
 */
export async function confirmInformation(page: Page): Promise<void> {
  const box = page.locator('.custom-control.custom-checkbox:has(a[href*="PassengerLaw"])').last();
  const input = box.locator('input[type="checkbox"]');
  await input.waitFor({ state: "attached", timeout: 15000 });
  await checkCustomControl(input, box.locator("label.custom-control-label"));
}

/**
 * The input is invisible under a styled label, so check() would wait for it to
 * become "visible" (the long delay). It is clicked directly in the DOM instead
 * (same events as a real click, instant); if the page did not react, the label
 * is clicked at its left edge (never on the rules link inside it).
 */
async function checkCustomControl(input: Locator, label: Locator): Promise<void> {
  if (await input.isChecked()) return;

  await input.evaluate((el) => (el as HTMLInputElement).click());
  if (await input.isChecked()) return;

  await label.click({ position: { x: 4, y: 4 }, timeout: 3000 }).catch(() => {});
  if (!(await input.isChecked())) throw new Error("checkbox did not become checked");
}

/**
 * Last safety check before paying: the trip summary must show the departure
 * time of the selected train. It only runs when ExitTime is a plain HH:MM, so
 * an unexpected time format never causes a false failure.
 */
export async function verifyTripSummary(page: Page, train: TrainRef): Promise<void> {
  const match = /^\s*(\d{1,2}:\d{2})\s*$/.exec(train.exit_time);
  if (!match) return;

  const summary = await page.locator(".ticketView").first().innerText();
  if (!normalizeDigits(summary).includes(match[1])) {
    throw new Error(`trip summary does not show departure time ${match[1]} for train ${train.train_number}`);
  }
}

const GREEN_BUTTON_BY_TEXT = 'button.btn-success:has-text("پرداخت")';
const GREEN_BUTTON = "button.btn.btn-success.btn-block";

/** The green payment button: by its text first, then by its classes. */
async function greenPaymentButton(page: Page): Promise<Locator> {
  if ((await page.locator(GREEN_BUTTON_BY_TEXT).count()) > 0) return page.locator(GREEN_BUTTON_BY_TEXT).first();
  return page.locator(GREEN_BUTTON).first();
}

/** Did the green button do its job? The captcha is shown, or the page is past it. */
async function purchaseStageReached(page: Page): Promise<boolean> {
  if (await findCaptchaCheckbox(page)) return true;
  // The picture challenge can pop up directly, without the checkbox step.
  if (await findChallengeFrame(page)) return true;
  if ((await page.locator(BANK_ITEM_SELECTOR).count()) > 0) return true;
  return isPaymentURL(page.url());
}

/**
 * Presses the green payment button on the passenger information page and
 * makes sure it worked: the captcha (or the bank list) must appear. The button
 * can be disabled for a moment, covered by an overlay or ignore a first click,
 * so the click is retried in stronger ways.
 */
export async function continuePurchase(page: Page, signal?: AbortSignal): Promise<void> {
  const button = await greenPaymentButton(page);
  await button.waitFor({ state: "visible", timeout: 15_000 });
  await button.scrollIntoViewIfNeeded().catch(() => undefined);

  // The form validates first; the button becomes enabled afterwards.
  for (let i = 0; i < 20 && !(await button.isEnabled()); i++) await sleep(500, signal);

  // The captcha may already be on this page before the click; then there is
  // nothing to verify after it.
  const alreadyThere = await purchaseStageReached(page);

  const clicks: Array<() => Promise<void>> = [
    () => button.click({ timeout: 5000 }),
    () => button.click({ force: true, timeout: 5000 }),
    () => button.dispatchEvent("click"),
  ];

  let lastError: Error | undefined;
  for (const [attempt, click] of clicks.entries()) {
    if (signal?.aborted) throw new Error("aborted");
    if (page.isClosed()) throw new Error("browser page was closed");

    try {
      await click();
    } catch (e) {
      lastError = new Error(`click payment button (attempt ${attempt + 1}): ${(e as Error).message}`);
      continue;
    }
    if (alreadyThere) return;

    // Give the captcha time to load after the click.
    for (let i = 0; i < 16; i++) {
      if (await purchaseStageReached(page)) return;
      await sleep(500, signal);
    }
    lastError = new Error(`payment button clicked (attempt ${attempt + 1}) but the captcha did not appear`);
  }

  throw lastError ?? new Error("payment button could not be clicked");
}
