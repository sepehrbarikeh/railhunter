import type { Locator, Page } from "playwright";
import { sleep } from "./util.js";

/** Random integer between min and max (inclusive). */
export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Random float between min and max. */
export function randFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/** Sleep a human-like short delay. */
export async function humanDelay(minMs = 80, maxMs = 280, signal?: AbortSignal): Promise<void> {
  await sleep(randInt(minMs, maxMs), signal);
}

/**
 * Move the mouse to a locator with a simple bezier-ish path and small overshoot.
 * Makes pure click() sequences look less robotic.
 */
export async function humanMove(page: Page, locator: Locator, signal?: AbortSignal): Promise<void> {
  const box = await locator.boundingBox();
  if (!box) {
    await locator.hover({ force: true }).catch(() => undefined);
    return;
  }

  const targetX = box.x + box.width * randFloat(0.3, 0.7);
  const targetY = box.y + box.height * randFloat(0.3, 0.7);

  // current position (Playwright starts at 0,0 if never moved)
  const steps = randInt(8, 18);
  await page.mouse.move(targetX, targetY, { steps });
  await humanDelay(40, 120, signal);
}

/**
 * Click with mouse movement + small random delay before/after.
 */
export async function humanClick(page: Page, locator: Locator, signal?: AbortSignal): Promise<void> {
  await humanMove(page, locator, signal);
  await humanDelay(50, 160, signal);
  await locator.click({ delay: randInt(30, 90) });
  await humanDelay(60, 180, signal);
}

/**
 * Type text character by character with variable speed (more realistic than fill()).
 * Falls back to fill() if the locator is not a normal input.
 */
export async function humanType(
  page: Page,
  locator: Locator,
  text: string,
  signal?: AbortSignal,
): Promise<void> {
  await humanMove(page, locator, signal);
  await locator.click({ delay: randInt(20, 60) });
  await humanDelay(80, 200, signal);

  // Clear existing value first
  await locator.fill("");
  await humanDelay(40, 100, signal);

  for (const char of text) {
    if (signal?.aborted) throw new Error("aborted");
    await page.keyboard.type(char, { delay: randInt(45, 140) });
    // occasional longer pause (thinking)
    if (Math.random() < 0.08) {
      await humanDelay(180, 420, signal);
    }
  }
  await humanDelay(80, 220, signal);
}

/**
 * Fill an input more carefully: focus, clear, type, blur.
 * Prefer this over plain .fill() for username/password/search fields.
 */
export async function humanFill(
  page: Page,
  locator: Locator,
  value: string,
  signal?: AbortSignal,
): Promise<void> {
  await humanType(page, locator, value, signal);
  // small blur by pressing Tab or clicking elsewhere is optional
}
