import { realpathSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { BrowserManager } from "./browser.js";
import { loadConfig, loadDotEnv, type Config } from "./config.js";
import { login } from "./raja/login.js";
import { runReservation, type ReserveInput } from "./raja/reserve.js";
import { search, type SearchInput } from "./raja/search.js";
import { fetchStations } from "./raja/stations.js";
import { SessionRegistry, type Account, type ProxyConfig, type Session } from "./session.js";
import { HttpError, errMessage } from "./util.js";

/**
 * HTTP API used by the Go backend (Express):
 *
 *   GET    /health
 *   POST   /stations                    {server, username?, password?} -> raw station.json of raja.ir
 *   POST   /sessions                    {username, password, phone, proxy?}  -> {id}
 *   POST   /sessions/:id/login
 *   POST   /sessions/:id/search         SearchInput -> raw train list JSON of Raja
 *   POST   /sessions/:id/reserve        ReserveInput -> 202, runs in the background
 *   GET    /sessions/:id/reserve        progress: {state, payment_url?, error?, error_code?}
 *   GET    /sessions/:id/captcha[?known=<id>]  current image challenge {state, challenge?:{id,guide,images[]}}
 *   POST   /sessions/:id/captcha        {challenge_id, selected:[tile numbers]} -> 202
 *   DELETE /sessions/:id                closes the browser context
 *
 * Errors: {error:{code,message}}. Optional auth: header X-Browser-Token.
 */
export function createApp(config: Config) {
  const sessions = new SessionRegistry(config.userAgent);
  const browsers = new BrowserManager(config, () => {
    console.error("browser disconnected - dropping", sessions.size, "session(s); it is relaunched on the next request");
    sessions.dropAll();
  });
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  // express 4 does not catch rejected promises by itself
  const wrap =
    (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
    (req, res, next) => {
      fn(req, res).catch(next);
    };

  app.get("/health", (_req, res) => {
    res.json({ ok: true, browser: browsers.isReady(), sessions: sessions.size });
  });

  app.use((req, _res, next) => {
    if (config.token && req.header("x-browser-token") !== config.token) {
      return next(new HttpError(401, "UNAUTHORIZED", "invalid token"));
    }
    next();
  });

  app.post(
    "/stations",
    wrap(async (req, res) => {
      const body = req.body as { server?: string; username?: string; password?: string };
      if (!body?.server?.trim()) throw new HttpError(400, "PROXY_REQUIRED", "a Raja proxy is required; direct connections are disabled");
      const proxy: ProxyConfig = { server: body.server, username: body.username, password: body.password };
      const text = await fetchStations(await browsers.get(), proxy, config.userAgent);
      res.type("application/json; charset=utf-8").send(text);
    }),
  );

  app.post(
    "/sessions",
    wrap(async (req, res) => {
      const body = req.body as { username?: string; password?: string; phone?: string; proxy?: ProxyConfig };
      if (!body.username || !body.password) throw new HttpError(400, "BAD_REQUEST", "username and password are required");
      const account: Account = { username: body.username, password: body.password, phone: body.phone ?? "" };
      if (!body.proxy?.server?.trim()) throw new HttpError(400, "PROXY_REQUIRED", "a Raja proxy is required; direct connections are disabled");
      const session = await sessions.create(await browsers.get(), account, body.proxy);
      res.status(201).json({ id: session.id });
    }),
  );

  const getSession = (id: string | undefined): Session => {
    const session = id ? sessions.get(id) : undefined;
    if (!session) throw new HttpError(404, "SESSION_NOT_FOUND", "session not found");
    return session;
  };

  app.get(
    "/sessions/:id/payment-handoff",
    wrap(async (req, res) => {
      const session = getSession(req.params.id);
      if (!session.paymentHandoff) {
        throw new HttpError(404, "HANDOFF_NOT_READY", "payment handoff is not ready");
      }
      res.setHeader("Cache-Control", "no-store, private");
      res.json(session.paymentHandoff);
    }),
  );

  app.delete(
    "/sessions/:id",
    wrap(async (req, res) => {
      const session = getSession(req.params.id);
      await sessions.delete(session.id);
      res.status(204).end();
    }),
  );

  app.post(
    "/sessions/:id/login",
    wrap(async (req, res) => {
      const session = getSession(req.params.id);
      await login(session.page, session.account);
      res.status(204).end();
    }),
  );

  app.post(
    "/sessions/:id/search",
    wrap(async (req, res) => {
      const session = getSession(req.params.id);
      const body = await search(session.page, req.body as SearchInput);
      res.type("application/json; charset=utf-8").send(body);
    }),
  );

  app.post(
    "/sessions/:id/reserve",
    wrap(async (req, res) => {
      const session = getSession(req.params.id);
      if (
        session.reservation.state === "running" ||
        session.reservation.state === "captcha_required" ||
        session.reservation.state === "payment_ready"
      ) {
        throw new HttpError(409, "CONFLICT", "a reservation is already running in this session");
      }
      const input = req.body as ReserveInput;
      input.captcha_wait_seconds ||= 300;
      input.hold_seconds ||= 600;
      session.reservation = { state: "running" };
      // reports through session.reservation; a throw must never become an unhandled rejection
      runReservation(session, input).catch((e) => {
        session.reservation = { state: "failed", error: errMessage(e), error_code: "internal_error" };
      });
      res.status(202).json(session.reservation);
    }),
  );

  // Captcha relay: the web app shows the challenge and sends the picked tiles back.
  app.get("/sessions/:id/captcha", (req, res, next) => {
    try {
      const view = getSession(req.params.id).captcha;
      res.setHeader("Cache-Control", "no-store");
      // `known=<id>`: the caller already has this challenge's pictures, leave them out.
      if (view.challenge && req.query.known === view.challenge.id) {
        res.json({ ...view, challenge: { id: view.challenge.id, guide: view.challenge.guide, images: [] }, images_omitted: true });
        return;
      }
      res.json(view);
    } catch (e) {
      next(e);
    }
  });

  app.post(
    "/sessions/:id/captcha",
    wrap(async (req, res) => {
      const session = getSession(req.params.id);
      const body = (req.body ?? {}) as { challenge_id?: unknown; selected?: unknown };
      const challenge = session.captcha.challenge;
      if (session.captcha.state !== "challenge" || !challenge || body.challenge_id !== challenge.id) {
        throw new HttpError(409, "STALE_CHALLENGE", "this captcha challenge is no longer current");
      }
      const selected = body.selected;
      if (
        !Array.isArray(selected) ||
        !selected.every((n) => Number.isInteger(n) && n >= 0 && n < challenge.images.length) ||
        new Set(selected).size !== selected.length
      ) {
        throw new HttpError(400, "BAD_REQUEST", "selected must be a list of distinct tile numbers");
      }
      session.captchaAnswer = { challengeId: challenge.id, selected: selected as number[] };
      res.status(202).json({ ok: true });
    }),
  );

  app.get("/sessions/:id/reserve", (req, res, next) => {
    try {
      res.json(getSession(req.params.id).reservation);
    } catch (e) {
      next(e);
    }
  });

  app.use((_req, _res, next) => next(new HttpError(404, "NOT_FOUND", "not found")));

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((e: unknown, _req: Request, res: Response, _next: NextFunction) => {
    let err: HttpError;
    if (e instanceof HttpError) err = e;
    else if ((e as { type?: string }).type === "entity.too.large") err = new HttpError(413, "TOO_LARGE", "request body is too large");
    else if ((e as { type?: string }).type === "entity.parse.failed") err = new HttpError(400, "BAD_REQUEST", "invalid JSON body");
    else err = new HttpError(500, "BROWSER_ERROR", errMessage(e));
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
  });

  const server = createServer(app);

  return {
    app,
    server,
    browsers,
    sessions,
    async shutdown() {
      server.close();
      await sessions.closeAll();
      await browsers.close();
    },
  };
}

// Start the service when this file is run directly (not when imported by tests).
// Compared as real paths: a plain string compare of URLs breaks with symlinks,
// spaces or special characters in the folder path, and the process would exit silently.
const isMain = (() => {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  loadDotEnv();
  const config = loadConfig();
  const app = createApp(config);

  app.server.listen(config.port, config.host, () => {
    console.log(
      `railhunter browser service listening on http://${config.host}:${config.port} (headless=${config.headless}, ua=${config.userAgent})`,
    );
  });

  const stop = () => {
    // never hang on a stuck browser: leave after 10 seconds whatever happens
    setTimeout(() => process.exit(0), 10_000).unref();
    void app.shutdown().finally(() => process.exit(0));
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  // Playwright raises "Target closed" style errors from event callbacks when Raja or Chromium closes a page.
  // They concern one session only, so they are logged and the service keeps serving the others.
  process.on("unhandledRejection", (reason) => console.error("[unhandledRejection]", reason));
  process.on("uncaughtException", (error) => console.error("[uncaughtException]", error));
}