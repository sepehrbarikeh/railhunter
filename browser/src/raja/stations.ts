import type { Browser } from "playwright";
import { createRajaContext, prepareRajaPage, type ProxyConfig } from "../session.js";
import { humanDelay } from "../human.js";
import { DEFAULT_USER_AGENT } from "../stealth.js";

const HOME_URL = "https://www.raja.ir/";
const STATION_LIST_URL = "https://www.raja.ir/assets/File/station.json";

/** Downloads station.json through the same mandatory-proxy context policy as sessions. */
export async function fetchStations(
  browser: Browser,
  proxy: ProxyConfig,
  userAgent = DEFAULT_USER_AGENT,
): Promise<string> {
  if (!proxy?.server?.trim()) throw new Error("Raja proxy is required; direct connections are disabled");

  const context = await createRajaContext(browser, proxy, userAgent);
  try {
    const page = await prepareRajaPage(context, userAgent);
    await page.goto(HOME_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await humanDelay(600, 1400);

    return await page.evaluate(async (url: string) => {
      const response = await fetch(url, {
        credentials: "same-origin",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
        },
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.text();
    }, STATION_LIST_URL);
  } finally {
    await context.close().catch(() => undefined);
  }
}
