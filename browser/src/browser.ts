import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import type { Browser, LaunchOptions } from "playwright";

chromium.use(StealthPlugin());

import type { Config } from "./config.js";

/** Owns the single Chromium/Chrome instance and relaunches it when it died. */
export class BrowserManager {
  private browser: Browser | null = null;
  private launching: Promise<Browser> | null = null;

  constructor(private config: Config, private onDisconnected: () => void = () => undefined) {}

  isReady(): boolean {
    return !!this.browser && this.browser.isConnected();
  }

  async get(): Promise<Browser> {
    if (this.browser?.isConnected()) return this.browser;
    if (!this.launching) {
      const launchOptions: LaunchOptions = {
        headless: this.config.headless,
        args: [
          "--no-sandbox",
          "--disable-dev-shm-usage",
          "--disable-blink-features=AutomationControlled",
          "--lang=fa-IR",
          "--disable-infobars",
          "--no-first-run",
          "--no-default-browser-check",
          "--password-store=basic",
          "--use-mock-keychain",
        ],
        ignoreDefaultArgs: ["--enable-automation"],
      };

      // Prefer real Chrome when requested (much better TLS fingerprint)
      if (this.config.channel) {
        launchOptions.channel = this.config.channel;
      }
      if (this.config.executablePath) {
        launchOptions.executablePath = this.config.executablePath;
      }

      this.launching = chromium
        .launch(launchOptions)
        .then((browser) => {
          this.browser = browser;
          browser.on("disconnected", () => {
            if (this.browser === browser) this.browser = null;
            try {
              this.onDisconnected();
            } catch (e) {
              console.error("onDisconnected failed", e);
            }
          });
          return browser;
        })
        .finally(() => {
          this.launching = null;
        });
    }
    return this.launching;
  }

  async close(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    await browser?.close().catch(() => undefined);
  }
}
