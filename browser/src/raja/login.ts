import type { Page } from "playwright";
import type { Account } from "../session.js";
import { humanClick, humanDelay, humanFill } from "../human.js";

const TOKEN_URL = "https://hostservice.raja.ir/token";

/** Opens raja.ir and logs the account in with more human-like interaction. */
export async function login(page: Page, account: Account): Promise<void> {
  // First navigation – give it time and don't rush
  await page.goto("https://www.raja.ir/", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  }).catch((e) => {
    throw new Error(`open Raja: ${e.message}`);
  });

  // Important: wait after landing so it doesn't look like instant bot activity
  await humanDelay(1200, 2200);

  // Optional light scroll to look more real
  await page.mouse.wheel(0, 300).catch(() => undefined);
  await humanDelay(400, 800);

  await humanClick(page, page.locator(".user"));
  await humanDelay(350, 700);

  await humanFill(page, page.locator("#UserName"), account.username);
  await humanDelay(250, 500);
  await humanFill(page, page.locator("#Password"), account.password);
  await humanDelay(400, 800);

  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().split("?")[0] === TOKEN_URL, { timeout: 60_000 }),
    humanClick(page, page.locator('button[type="submit"]')),
  ]).catch((e) => {
    throw new Error(`submit login: ${e.message}`);
  });

  const status = response.status();
  if (status < 200 || status >= 300) {
    const body = await response.text().catch(() => "");
    throw new Error(`login request failed: status=${status} body=${body}`);
  }

  // Settle after login
  await humanDelay(800, 1600);
}
