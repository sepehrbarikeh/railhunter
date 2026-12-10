import type { Browser, BrowserContext, Page } from "playwright";
import { randomUUID } from "node:crypto";
import {
  applyContextStealth,
  applyPageCdpStealth,
  buildBrowserHeaders,
  DEFAULT_USER_AGENT,
} from "./stealth.js";
import { HttpError } from "./util.js";

export interface Account {
  username: string;
  password: string;
  phone: string;
}

export interface ProxyConfig {
  server: string;
  username?: string;
  password?: string;
}

export type ReserveStateName =
  | "idle"
  | "running"
  | "captcha_required" // the green button was pressed; a person solves the captcha in the window
  | "payment_ready" // Raja bank-selection page was reached
  | "done"
  | "failed";

export interface PaymentHandoff {
  payment_url: string;
  storage_state: Awaited<ReturnType<BrowserContext["storageState"]>>;
}

/** One ArCaptcha image challenge, relayed to the person using the RailHunter web app. */
export interface CaptchaChallenge {
  /** Changes whenever Raja shows a different challenge. */
  id: string;
  /** The instruction, e.g. "تصاویر شامل توپ گلف را انتخاب کنید." */
  guide: string;
  /** Data URIs of the tiles in DOM order (index = tile number). */
  images: string[];
}

export interface CaptchaView {
  /** none: no reservation at the captcha stage; waiting: widget loading/verifying; challenge: tiles ready;
   *  submitted: the person's answer was sent, waiting for Raja's verdict. */
  state: "none" | "waiting" | "challenge" | "submitted";
  challenge?: CaptchaChallenge;
  updated_at: number;
  /** What the relay sees right now (for troubleshooting: shown in the web app while waiting). */
  debug?: string;
}

export interface CaptchaAnswer {
  challengeId: string;
  selected: number[];
}

export interface ReserveState {
  state: ReserveStateName;
  payment_url?: string;
  error?: string;
  /** "captcha_timeout" when nobody solved the captcha in time. */
  error_code?: string;
}

/** One Raja login: its own browser context (cookies) and page. */
export class Session {
  readonly id = randomUUID();
  readonly createdAt = Date.now();
  reservation: ReserveState = { state: "idle" };
  paymentHandoff?: PaymentHandoff;
  captcha: CaptchaView = { state: "none", updated_at: Date.now() };
  captchaAnswer?: CaptchaAnswer;
  readonly abort = new AbortController();

  constructor(
    readonly context: BrowserContext,
    readonly page: Page,
    readonly account: Account,
  ) {}

  async close(): Promise<void> {
    this.abort.abort();
    await this.context.close().catch(() => undefined);
  }
}


import { HttpError } from "./util.js";
import {
  applyContextStealth,
  applyPageCdpStealth,
  buildBrowserHeaders,
  DEFAULT_USER_AGENT,
} from "./stealth.js";

const MAX_SESSIONS = Number(process.env.BROWSER_MAX_SESSIONS || 30);
const MAX_SESSION_AGE_MS = 45 * 60 * 1000;

/** Create every Raja context through one mandatory-proxy policy. */
export async function createRajaContext(
  browser: Browser,
  proxy: ProxyConfig | undefined,
  userAgent: string = DEFAULT_USER_AGENT,
): Promise<BrowserContext> {
  if (!proxy?.server?.trim()) {
    throw new HttpError(400, "PROXY_REQUIRED", "a Raja proxy is required; direct connections are disabled");
  }

  const context = await browser.newContext({
    locale: "fa-IR",
    timezoneId: "Asia/Tehran",
    userAgent,
    viewport: { width: 1366, height: 768 },
    screen: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    colorScheme: "light",
    reducedMotion: "no-preference",
    extraHTTPHeaders: buildBrowserHeaders(),
    permissions: ["geolocation"],
    geolocation: { latitude: 35.6892, longitude: 51.3890 },
    proxy: {
      server: proxy.server,
      username: proxy.username || undefined,
      password: proxy.password || undefined,
    },
  });

  try {
    await applyContextStealth(context, userAgent);
    return context;
  } catch (error) {
    await context.close().catch(() => undefined);
    throw error;
  }
}

export async function prepareRajaPage(context: BrowserContext, userAgent: string = DEFAULT_USER_AGENT): Promise<Page> {
  const page = await context.newPage();
  await applyPageCdpStealth(page, userAgent);
  return page;
}

export class SessionRegistry {
  private sessions = new Map<string, Session>();
  private reaper: NodeJS.Timeout;
  /** Serializes session creation so we don't open many raja.ir pages at the exact same moment. */
  private createChain: Promise<unknown> = Promise.resolve();

  constructor(private userAgent: string = DEFAULT_USER_AGENT) {
    this.reaper = setInterval(() => {
      for (const session of this.sessions.values()) {
        if (Date.now() - session.createdAt > MAX_SESSION_AGE_MS) {
          this.delete(session.id).catch((e) => console.error("session cleanup failed", e));
        }
      }
    }, 60_000);
    this.reaper.unref();
  }

  async create(browser: Browser, account: Account, proxy: ProxyConfig): Promise<Session> {
    if (this.sessions.size >= MAX_SESSIONS) {
      throw new HttpError(503, "TOO_MANY_SESSIONS", "too many open browser sessions, try again shortly");
    }

    // Stagger creation: wait for previous create to finish + small gap
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const prev = this.createChain;
    this.createChain = prev.then(() => gate);
    await prev;
    // small random gap between new sessions (helps with rate-limit)
    await new Promise((r) => setTimeout(r, 800 + Math.floor(Math.random() * 1500)));

    let context: BrowserContext;
    try {
      context = await createRajaContext(browser, proxy, this.userAgent);
    } catch (e) {
      release();
      throw e;
    }
    context.setDefaultTimeout(45_000);
    context.setDefaultNavigationTimeout(60_000);

    let page: Page;
    try {
      page = await prepareRajaPage(context, this.userAgent);

      const session = new Session(context, page, account);
      this.sessions.set(session.id, session);
      return session;
    } catch (e) {
      await context.close().catch(() => undefined);
      throw e;
    } finally {
      release(); // allow next session creation to proceed
    }
  }

  get(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  async delete(id: string): Promise<boolean> {
    const session = this.sessions.get(id);
    if (!session) return false;
    this.sessions.delete(id);
    await session.close();
    return true;
  }

  dropAll(): void {
    for (const session of this.sessions.values()) {
      session.abort.abort();
      session.reservation = {
        state: "failed",
        error: "browser closed unexpectedly",
        error_code: "browser_crashed",
      };
    }
    this.sessions.clear();
  }

  async closeAll(): Promise<void> {
    clearInterval(this.reaper);
    await Promise.all([...this.sessions.keys()].map((id) => this.delete(id)));
  }

  get size(): number {
    return this.sessions.size;
  }
}