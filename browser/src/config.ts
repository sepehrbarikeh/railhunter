import { DEFAULT_USER_AGENT } from "./stealth.js";

export interface Config {
  host: string;
  port: number;
  headless: boolean;
  executablePath?: string;
  /** "chrome" | "chromium" | undefined. "chrome" uses the real installed Google Chrome. */
  channel?: "chrome" | "chromium";
  token: string;
  userAgent: string;
}

/** Reads ./.env (if present) into process.env; real environment variables win. */
export function loadDotEnv(): void {
  try {
    process.loadEnvFile(".env");
  } catch {
    // no .env file: defaults and the real environment are used
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const channelRaw = (env.BROWSER_CHANNEL || "chrome").trim().toLowerCase();
  const channel =
    channelRaw === "chromium" ? ("chromium" as const) : ("chrome" as const);

  return {
    host: env.HOST || "127.0.0.1",
    port: Number(env.PORT || 3100),
    // Default is a visible window: the captcha is solved by a person.
    headless: (env.BROWSER_HEADLESS ?? "false").toLowerCase() === "true",
    executablePath: env.BROWSER_EXECUTABLE_PATH || undefined,
    channel,
    token: env.BROWSER_SERVICE_TOKEN || "",
    userAgent: (env.BROWSER_USER_AGENT || "").trim() || DEFAULT_USER_AGENT,
  };
}
