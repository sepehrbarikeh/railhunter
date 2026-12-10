import type { Page } from "playwright";
import { humanClick, humanDelay, humanFill, humanMove, randInt } from "../human.js";
import { sleep } from "../util.js";

export interface SearchInput {
  origin_name: string;
  destination_name: string;
  /** The travel day in the Jalali calendar (the website's date picker is Jalali). */
  jalali: { year: number; month: number; month_name: string; day: number };
  passenger_count: number;
  passenger_type: "NORMAL" | "FEMALE" | "MALE";
  charter_coupe: boolean;
}

const TRAIN_RESPONSE_TIMEOUT_MS = 60_000;

/**
 * Fills the search form and returns the raw JSON body of Raja's train list
 * (the "TrainListEqWithCaptcha" response); the Go backend parses it.
 */
export async function search(page: Page, input: SearchInput): Promise<string> {
  // Listen before the form is submitted, so the response cannot be missed.
  const trainList = new Promise<string>((resolve, reject) => {
    page.on("response", async (response) => {
      if (!response.url().includes("TrainListEqWithCaptcha")) return;
      try {
        resolve(await response.text());
      } catch (e) {
        reject(new Error(`read train response body: ${(e as Error).message}`));
      }
    });
  });
  trainList.catch(() => undefined);

  await fillSearchForm(page, input);

  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`wait for train response: timed out after ${TRAIN_RESPONSE_TIMEOUT_MS / 1000}s`)),
      TRAIN_RESPONSE_TIMEOUT_MS,
    );
  });

  try {
    const body = await Promise.race([trainList, timeout]);
    JSON.parse(body); // fail here, with a clear message, if it is not JSON
    return body;
  } finally {
    clearTimeout(timer);
  }
}

async function fillSearchForm(page: Page, input: SearchInput): Promise<void> {
  await step("select origin station", () =>
    selectStation(page, input.origin_name, 'app-stations[name="fromStation"] input[role="combobox"]'),
  );
  await humanDelay(200, 500);
  await step("select destination station", () =>
    selectStation(page, input.destination_name, 'app-stations[name="toStation"] input[role="combobox"]'),
  );
  await humanDelay(180, 450);
  await step("select travel date", () => selectDate(page, input.jalali));
  await humanDelay(150, 400);
  await step("select passenger count", () => selectPassengerCount(page, input.passenger_count));
  await humanDelay(120, 350);
  await step("select passenger type", () => selectPassengerType(page, input.passenger_type));
  await humanDelay(100, 300);
  await step("select charter", () => selectCharter(page, input.charter_coupe));
  await humanDelay(250, 600);
  await step("click search", () => humanClick(page, page.locator("#btnsearchticket")));
}

async function step(name: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (e) {
    throw new Error(`${name}: ${(e as Error).message}`);
  }
}

async function selectStation(page: Page, name: string, inputSelector: string): Promise<void> {
  const input = page.locator(inputSelector);
  await humanClick(page, input);
  await humanDelay(80, 200);
  await humanFill(page, input, name);
  const options = page.locator('.ng-dropdown-panel .ng-option[role="option"]');
  await options.first().waitFor();
  await humanDelay(120, 300);
  // "تهران" also matches "شرق تهران(ورامین)": prefer the exact name, else the first match.
  const exact = options.filter({ hasText: new RegExp(`^\\s*${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`) });
  const choice = (await exact.count()) > 0 ? exact.first() : options.filter({ hasText: name }).first();
  await humanClick(page, choice);
}

async function selectDate(page: Page, date: SearchInput["jalali"]): Promise<void> {
  await humanClick(page, page.locator(".icon-calendar"));
  await humanDelay(150, 350);
  await page.locator('select[aria-label="Select year"]').selectOption(String(date.year));
  await humanDelay(80, 180);
  await page.locator('select[aria-label="Select month"]').selectOption(String(date.month));
  await humanDelay(100, 250);
  const day = page
    .locator(`ngb-datepicker .ngb-dp-day:not(.hidden)[aria-label="${date.year}-${date.month_name}-${date.day}"]`)
    .first();
  await humanClick(page, day);
}

async function selectPassengerCount(page: Page, count: number): Promise<void> {
  if (!Number.isInteger(count) || count < 1) throw new Error("passenger count must be greater than zero");

  await humanClick(page, page.locator("#dropdownPassenger"));
  await humanDelay(120, 280);

  const adults = page.locator("#Adult");
  const current = Number.parseInt(await adults.inputValue(), 10);
  if (Number.isNaN(current)) throw new Error("cannot read the current passenger count");
  if (current > count) throw new Error(`current passenger count (${current}) is greater than target (${count})`);

  const plus = page.locator('button[title="plus-adult"]');
  for (let i = 0; i < count - current; i++) {
    await humanClick(page, plus);
    await humanDelay(80, 200);
  }
}

async function selectPassengerType(page: Page, type: SearchInput["passenger_type"]): Promise<void> {
  const dropdown = page.locator("#dropdownTikcetType");
  await humanClick(page, dropdown);
  await humanDelay(100, 250);

  const selectors = {
    NORMAL: 'label.type-passenger:has(input[aria-label="changeticketFamily"])',
    MALE: 'label.type-passenger:has(input[aria-label="changeticketMale"])',
    FEMALE: 'label.type-passenger:has(input[aria-label="changeticketFamale"])',
  } as const;
  const selector = selectors[type];
  if (!selector) throw new Error(`unsupported passenger type: ${type}`);

  await humanClick(page, page.locator(selector));
  await humanDelay(80, 180);
  await humanClick(page, dropdown); // close the dropdown
}

async function selectCharter(page: Page, charter: boolean): Promise<void> {
  if ((await page.locator("#CharterCoupe").isChecked()) === charter) return;
  await humanClick(page, page.locator('label.custom-control-label[for="CharterCoupe"]'));
}
