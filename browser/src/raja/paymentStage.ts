import { mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import type { BrowserContext, Page } from "playwright";
import { sleep } from "../util.js";
import { BANK_ITEM_SELECTOR } from "./payment.js";

/** Visible indicators for Raja's bank-selection page. */
const BANK_LIST_SELECTORS = [
  BANK_ITEM_SELECTOR,
  ".banklist",
  ".DivBank",
  '[class*="banklist" i]',
  '[class*="bank-list" i]',
];
const BANK_TEXT = /انتخاب\s*درگاه|درگاه\s*پرداخت|پرداخت\s*اینترنتی/;

export interface PaymentStage {
  /** The address the person should be sent to (the page that shows the stage). */
  url: string;
  how: string;
}


export async function detectPaymentStage(
  context: BrowserContext,
): Promise<PaymentStage | null> {
  const pages = context.pages().filter((page) => !page.isClosed());

  for (const page of pages) {
    for (const frame of page.frames()) {
      if (frame.isDetached()) continue;

      for (const selector of BANK_LIST_SELECTORS) {
        const matches = frame.locator(selector);
        const count = await matches.count().catch(() => 0);

        for (let index = 0; index < Math.min(count, 20); index++) {
          const visible = await matches.nth(index).isVisible().catch(() => false);
          if (!visible) continue;

          console.log("[PAYMENT] Visible bank-selection element detected:", {
            selector,
            pageURL: page.url(),
            frameURL: frame.url(),
          });

          // Return the top-level Raja page URL, not an iframe URL or bank gateway.
          return {
            url: page.url(),
            how: `visible bank list (${selector})`,
          };
        }
      }

      const text = await frame
        .locator("body")
        .innerText({ timeout: 1500 })
        .catch(() => "");

      if (BANK_TEXT.test(text)) {
        console.log("[PAYMENT] Bank-selection wording detected:", {
          pageURL: page.url(),
          frameURL: frame.url(),
        });

        return {
          url: page.url(),
          how: "bank-selection wording",
        };
      }
    }
  }

  return null;
}

function debugDir(): string {
  const base =
    process.env.RAILHUNTER_DATA_DIR ||
    (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "RailHunter") : path.join(homedir() || tmpdir(), ".railhunter"));
  return path.join(base, "logs");
}

/** Saves a screenshot + HTML of every page of the session, so a stuck payment stage can be looked at. */
export async function dumpPages(context: BrowserContext, why: string): Promise<void> {
  try {
    const dir = debugDir();
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const pages: Page[] = context.pages().filter((p) => !p.isClosed());
    console.log(`[PAYMENT] ${why}; pages:`, pages.map((p) => p.url()));
    for (const [i, p] of pages.entries()) {
      await p.screenshot({ path: path.join(dir, `payment-${stamp}-${i}.png`), timeout: 5000 }).catch(() => undefined);
      const html = (await p.content().catch(() => "")).slice(0, 400_000);
      writeFileSync(path.join(dir, `payment-${stamp}-${i}.html`), `<!-- ${why}\nurl: ${p.url()} -->\n${html}`);
    }
    console.log(`[PAYMENT] diagnostics saved in ${dir} (payment-${stamp}-*.png / .html)`);
  } catch (error) {
    console.error("[PAYMENT] could not save diagnostics:", error instanceof Error ? error.message : error);
  }
}

/** Polls until the payment stage is reached; null on timeout. Saves diagnostics once if it takes long. */
export async function waitForPaymentStage(context: BrowserContext, timeoutMs: number, signal?: AbortSignal): Promise<PaymentStage | null> {
  const started = Date.now();
  let dumped = false;
  for (;;) {
    if (signal?.aborted) throw new Error("aborted");
    if (context.pages().every((p) => p.isClosed())) throw new Error("browser page was closed");
    const stage = await detectPaymentStage(context);
    if (stage) {
      console.log(`[PAYMENT] stage reached: ${stage.how}`);
      return stage;
    }
    const waited = Date.now() - started;
    if (!dumped && waited > 15_000) {
      dumped = true;
      await dumpPages(context, "payment stage not recognised 15 s after the captcha was accepted");
    }
    if (waited >= timeoutMs) return null;
    await sleep(500, signal);
  }
}
