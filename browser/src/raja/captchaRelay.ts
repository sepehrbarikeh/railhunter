import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

import type { Frame, Page } from "playwright";

import type { Session } from "../session.js";
import { sleep } from "../util.js";
import { findCaptchaCheckbox } from "./payment.js";
import { detectPaymentStage } from "./paymentStage.js";

/* =========================================================
   CONFIGURATION
========================================================= */


interface CaptchaChallenge {
  id: string;
  guide: string;
  images: string[];
}

async function extractCaptcha(
  context: Page | Frame
): Promise<CaptchaChallenge | null> {
  const container = context.locator(
    "#arcaptcha_full_body_container"
  );

  if (!(await container.count())) {
    return null;
  }

  const guide = await container
    .locator("#guide")
    .innerText()
    .catch(() => "");

  const images = await container
    .locator("#images-section .challenge-image img")
    .evaluateAll((elements) =>
      elements
        .map((element) => (element as HTMLImageElement).src)
        .filter((src) => src.startsWith("https://"))
    );

  if (!guide.trim() || images.length === 0) {
    return null;
  }

  const id = await container.getAttribute("data-widget-id");

  return {
    id: id ?? "",
    guide: guide.trim(),
    images,
  };
}

const TILES = "#images-section .challenge-image";
const TILE_IMAGES = "#images-section .challenge-image img";
const GUIDE = "#guide";
const SUBMIT = "#submit-btn";
const TOKEN = "#arcaptcha-token";

const SUBMIT_GRACE_MS = 8_000;
const CHECKBOX_RETRY_MS = 5_000;
const POLL_MS = 400;
const DIAGNOSTIC_INTERVAL_MS = 3_000;

export const timing = {
  pollMs: POLL_MS,
  submitGraceMs: SUBMIT_GRACE_MS,
  checkboxRetryMs: CHECKBOX_RETRY_MS,
};

/* =========================================================
   FRAME DETECTION
========================================================= */

/**
 * Finds the frame containing the image challenge.
 *
 * The challenge can be inside the main page or an iframe.
 * We inspect every attached frame independently.
 */
export async function findChallengeFrame(
  page: Page,
): Promise<Frame | null> {
  for (const frame of page.frames()) {
    if (frame.isDetached()) continue;

    try {
      const container = frame.locator(
        "#arcaptcha_full_body_container"
      );

      if (!(await container.count())) {
        continue;
      }

      const guide = container.locator("#guide");
      const tiles = container.locator(
        "#images-section .challenge-image"
      );

      const guideText = await guide
        .first()
        .innerText()
        .catch(() => "");

      const tileCount = await tiles.count();

      if (guideText.trim() && tileCount > 0) {
        return frame;
      }
    } catch {
      // Frame may have been detached.
    }
  }

  return null;
}

/**
 * Diagnostic information for every frame.
 */
async function inspectFrames(page: Page): Promise<void> {
  const results = [];

  for (const frame of page.frames()) {
    if (frame.isDetached()) continue;

    try {
      const guideCount = await frame.locator(GUIDE).count();

      const sectionCount = await frame
        .locator("#images-section")
        .count();

      const tileCount = await frame.locator(TILES).count();

      const imageCount = await frame.locator(TILE_IMAGES).count();

      results.push({
        url: frame.url(),
        guideCount,
        sectionCount,
        tileCount,
        imageCount,
      });
    } catch (error) {
      results.push({
        url: frame.url(),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  console.log("[CAPTCHA] Frame inspection:", results);
}

/* =========================================================
   CAPTCHA TOKEN
========================================================= */

async function readToken(page: Page): Promise<string> {
  for (const frame of page.frames()) {
    if (frame.isDetached()) continue;

    const value = await frame
      .locator(TOKEN)
      .first()
      .inputValue({ timeout: 500 })
      .catch(() => "");

    if (value.trim()) return value.trim();
  }

  return "";
}

/**
 * A captcha is accepted only after the submitted answer produces a token
 * different from the token that existed before submission and the challenge
 * widget has disappeared. A visible bank-selection stage is also conclusive.
 */
async function passed(
  page: Page,
  submittedAt: number,
  tokenBeforeSubmit: string,
): Promise<boolean> {
  const paymentStage = await detectPaymentStage(page.context());

  if (paymentStage) {
    console.log("[CAPTCHA] Bank-selection stage detected:", {
      how: paymentStage.how,
      url: paymentStage.url,
    });
    return true;
  }

  if (submittedAt <= 0) return false;

  const currentToken = await readToken(page);
  if (!currentToken || currentToken === tokenBeforeSubmit) return false;

  const challengeStillVisible = await findChallengeFrame(page);
  if (challengeStillVisible) return false;

  console.log("[CAPTCHA] Accepted: new token received and challenge closed");
  return true;
}


/* =========================================================
   CHALLENGE EXTRACTION
========================================================= */

interface ChallengeKey {
  id: string;
  guide: string;
  srcs: string[];
}

/**
 * Reads the instruction and image URLs directly from the DOM.
 *
 * IMPORTANT:
 * Images are sent as their original URLs.
 * No screenshot, download or Base64 conversion is performed.
 */
async function readChallengeKey(
  frame: Frame,
): Promise<ChallengeKey | null> {
  try {
    const tileCount = await frame.locator(TILES).count();

    if (tileCount === 0) {
      return null;
    }

    const imageCount = await frame.locator(TILE_IMAGES).count();

    if (imageCount !== tileCount) {
      return null;
    }

    const srcs = await frame
      .locator(TILE_IMAGES)
      .evaluateAll((elements) =>
        elements.map((element) => {
          const img = element as HTMLImageElement;

          return img.src || img.getAttribute("src") || "";
        }),
      );

    if (
      srcs.length !== tileCount ||
      srcs.some((src) => !src.trim())
    ) {
      return null;
    }

    const guide = (
      await frame
        .locator(GUIDE)
        .first()
        .innerText({ timeout: 1500 })
        .catch(() => "")
    ).trim();

    if (!guide) {
      return null;
    }


    const container = frame.locator(
      "#arcaptcha_full_body_container"
    );

    const widgetId = await container
      .getAttribute("data-widget-id")
      .catch(() => null);

    if (!widgetId) {
      return null;
    }

    // Normalize URLs in case any image uses a relative address.
    const absoluteURLs = srcs.map((src) =>
      new URL(src, frame.url()).toString(),
    );

    const id = createHash("sha1")
      .update(guide + "\n" + absoluteURLs.join("\n"))
      .digest("hex")
      .slice(0, 16);

    return {
      id,
      guide,
      srcs: absoluteURLs,
    };
  } catch (error) {
    console.error(
      "[CAPTCHA] Challenge extraction failed:",
      error instanceof Error ? error.message : error,
    );

    return null;
  }
}

/**
 * Creates the challenge object for the frontend.
 *
 * images contains direct HTTP(S) image URLs.
 */
export async function snapshotChallenge(
  page: Page,
  frame: Frame,
  shown?: CaptchaChallenge,
): Promise<CaptchaChallenge | null> {
  const key = await readChallengeKey(frame);

  if (!key) {
    return null;
  }

  if (shown && shown.id === key.id) {
    return shown;
  }

  return {
    id: key.id,
    guide: key.guide,
    images: key.srcs,
  };
}

/* =========================================================
   APPLY USER ANSWER
========================================================= */

/**
 * Applies the selected tile indexes and confirms the challenge.
 *
 * This function only applies selections explicitly supplied
 * by the user through the frontend.
 */
async function applyAnswer(
  frame: Frame,
  selected: number[],
): Promise<void> {
  const tiles = frame.locator(TILES);
  const count = await tiles.count();

  if (count === 0) {
    throw new Error("Captcha tiles disappeared");
  }

  for (const index of [...selected].sort((a, b) => a - b)) {
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw new Error(`Invalid captcha tile index: ${index}`);
    }

    await tiles.nth(index).click({
      timeout: 5000,
    });

    await sleep(120 + Math.random() * 220);
  }

  await sleep(200 + Math.random() * 300);

  const submit = frame.locator(SUBMIT).first();

  if (!(await submit.isVisible().catch(() => false))) {
    throw new Error("Captcha submit button is not visible");
  }

  await submit.click({
    timeout: 5000,
  });
}

/* =========================================================
   SESSION STATE
========================================================= */

const setView = (
  session: Session,
  state: "none" | "waiting" | "challenge" | "submitted",
  challenge?: CaptchaChallenge,
): void => {
  session.captcha = {
    state,
    challenge,
    updated_at: Date.now(),
    debug: session.captcha.debug,
  };
};

/**
 * Updates the diagnostic message.
 */
const note = (session: Session, message: string): void => {
  if (session.captcha.debug === message) {
    return;
  }

  session.captcha.debug = message;
  session.captcha.updated_at = Date.now();

  console.log(`[CAPTCHA] ${message}`);
};

/* =========================================================
   DIAGNOSTICS
========================================================= */

function debugDir(): string {
  const base =
    process.env.RAILHUNTER_DATA_DIR ||
    (process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "RailHunter")
      : path.join(homedir() || tmpdir(), ".railhunter"));

  return path.join(base, "logs");
}

/**
 * Saves the browser screenshot and page HTML.
 */
async function dumpPage(
  page: Page,
  reason: string,
): Promise<void> {
  try {
    const dir = debugDir();

    mkdirSync(dir, { recursive: true });

    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-");

    const screenshotPath = path.join(
      dir,
      `captcha-${stamp}.png`,
    );

    const htmlPath = path.join(
      dir,
      `captcha-${stamp}.html`,
    );

    await page
      .screenshot({
        path: screenshotPath,
        timeout: 5000,
        fullPage: true,
      })
      .catch(() => undefined);

    const html = await page
      .content()
      .catch(() => "");

    const frames = page.frames().map((frame) => ({
      url: frame.url(),
      name: frame.name(),
    }));

    writeFileSync(
      htmlPath,
      [
        `<!-- Reason: ${reason} -->`,
        `<!-- URL: ${page.url()} -->`,
        `<!-- Frames: ${JSON.stringify(frames)} -->`,
        html.slice(0, 400_000),
      ].join("\n"),
    );

    console.log("[CAPTCHA] Diagnostics saved:", {
      directory: dir,
      screenshotPath,
      htmlPath,
      reason,
    });
  } catch (error) {
    console.error(
      "[CAPTCHA] Could not save diagnostics:",
      error instanceof Error ? error.message : error,
    );
  }
}

/* =========================================================
   MAIN CAPTCHA RELAY
========================================================= */

/**
 * Waits for ArCaptcha, publishes the challenge to the frontend,
 * receives the user's selection and applies it in Playwright.
 *
 * Returns:
 *   true  -> captcha accepted
 *   false -> timeout
 *
 * Throws:
 *   aborted -> session cancelled
 */
export async function relayCaptcha(
  session: Session,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<boolean> {
  const { page } = session;

  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;

  let lastCheckboxClick = 0;
  let submittedAt = 0;
  let tokenBeforeSubmit = "";
  let lastDump = 0;
  let lastDiagnostic = 0;
  let lastCaptchaSeenAt = 0;
  let sawCaptcha = false;

  let result = false;

  console.log("[CAPTCHA] Relay started:", {
    sessionId: session.id,
    timeoutMs,
    pageURL: page.url(),
  });

  setView(session, "waiting");
  note(session, "waiting for captcha challenge");

  try {
    while (Date.now() < deadline) {
      if (signal.aborted) {
        throw new Error("aborted");
      }

      if (page.isClosed()) {
        throw new Error("browser page was closed");
      }

      // Check whether Raja has accepted the captcha.
      if (await passed(page, submittedAt, tokenBeforeSubmit)) {
        note(session, "captcha accepted");

        result = true;
        return true;
      }


      // Look for the challenge in all browser frames.
      const frame = await findChallengeFrame(page);

      if (frame) {
        sawCaptcha = true;
        lastCaptchaSeenAt = Date.now();
        const challenge = await snapshotChallenge(
          page,
          frame,
          session.captcha.challenge,
        );

        if (!challenge) {
          note(
            session,
            "challenge detected but images or guide are not ready",
          );
        } else {
          const shown = session.captcha.challenge;
          const answer = session.captchaAnswer;

          note(
            session,
            `challenge ready (${challenge.images.length} images)`,
          );

          // New challenge detected.
          if (!shown || shown.id !== challenge.id) {
            session.captchaAnswer = undefined;
            submittedAt = 0;
            tokenBeforeSubmit = "";

            console.log(
              "[CAPTCHA] New challenge detected:",
              {
                id: challenge.id,
                guide: challenge.guide,
                imageCount: challenge.images.length,
                images: challenge.images,
              },
            );

            setView(session, "challenge", challenge);
          }

          // User has submitted an answer.
          else if (
            answer &&
            answer.challengeId === challenge.id &&
            session.captcha.state === "challenge"
          ) {
            session.captchaAnswer = undefined;

            try {
              tokenBeforeSubmit = await readToken(page);

              console.log(
                "[CAPTCHA] Applying user selection:",
                {
                  challengeId: challenge.id,
                  selected: answer.selected,
                },
              );

              await applyAnswer(frame, answer.selected);

              submittedAt = Date.now();

              note(session, "answer submitted, waiting for Raja");

              setView(session, "submitted", challenge);
            } catch (error) {
              console.error(
                "[CAPTCHA] Applying answer failed:",
                error instanceof Error
                  ? error.message
                  : error,
              );

              setView(session, "challenge", challenge);

              note(
                session,
                "could not apply answer; challenge is still available",
              );
            }

            await sleep(1000, signal);
            continue;
          }

          // Raja did not accept the answer.
          else if (
            session.captcha.state === "submitted" &&
            submittedAt > 0 &&
            Date.now() - submittedAt > SUBMIT_GRACE_MS
          ) {
            note(
              session,
              "answer was not accepted yet; user can try again",
            );

            setView(session, "challenge", challenge);
          }
        }
      } else {
        // Raja may navigate away from the captcha without reaching the bank
        // selection page (for example, when the user closes the challenge).
        // Do not keep publishing a stale waiting state forever.
        if (sawCaptcha && Date.now() - lastCaptchaSeenAt > 5_000) {
          const checkbox = await findCaptchaCheckbox(page);
          if (!checkbox) {
            note(session, "captcha page was left; closing captcha request");
            return false;
          }
        }

        // No challenge currently visible.
        if (session.captcha.state !== "waiting") {
          setView(session, "waiting");
        }

        // Try to find the checkbox.
        if (
          Date.now() - lastCheckboxClick >
          CHECKBOX_RETRY_MS
        ) {
          const checkbox = await findCaptchaCheckbox(page);

          if (checkbox) {
            lastCheckboxClick = Date.now();

            note(session, "captcha checkbox found");

            await checkbox
              .hover({ timeout: 2000 })
              .catch(() => undefined);

            await sleep(250 + Math.random() * 400, signal);

            const clicked = await checkbox
              .click({ timeout: 3000 })
              .then(() => true)
              .catch(() => false);

            if (clicked) {
              sawCaptcha = true;
              lastCaptchaSeenAt = Date.now();
              note(
                session,
                "checkbox clicked, waiting for the challenge",
              );
            } else {
              note(
                session,
                "checkbox found but click failed",
              );
            }
          } else {
            note(
              session,
              "waiting: checkbox and image challenge are not visible",
            );
          }
        }
      }

      await sleep(2000);

      console.log("[CAPTCHA] Post-click DOM:", {
        url: page.url(),
        title: await page.title(),
        arcaptcha: await page.locator("#arcaptcha").count(),
        guide: await page.locator("#guide").count(),
        imageSection: await page.locator("#images-section").count(),
        challengeTiles: await page
          .locator("#images-section .challenge-image")
          .count(),
        token: await page.locator("#arcaptcha-token").count(),
        tokenPresent: Boolean(await readToken(page)),
      });

      // Periodically inspect every frame.
      if (
        Date.now() - lastDiagnostic >
        DIAGNOSTIC_INTERVAL_MS
      ) {
        lastDiagnostic = Date.now();

        console.log("[CAPTCHA] Current status:", {
          state: session.captcha.state,
          debug: session.captcha.debug,
          pageURL: page.url(),
          frameCount: page.frames().length,
          elapsedMs: Date.now() - startedAt,
        });

        await inspectFrames(page);
      }

      // Save diagnostic evidence if the challenge does not appear.
      if (
        session.captcha.state === "waiting" &&
        Date.now() - startedAt > 20_000 &&
        Date.now() - lastDump > 90_000
      ) {
        lastDump = Date.now();

        await dumpPage(
          page,
          session.captcha.debug ??
          "challenge was not detected",
        );
      }

      await sleep(POLL_MS, signal);
    }

    note(
      session,
      "captcha timeout: challenge was not completed in time",
    );

    console.warn("[CAPTCHA] Relay timed out:", {
      sessionId: session.id,
      elapsedMs: Date.now() - startedAt,
      state: session.captcha.state,
      debug: session.captcha.debug,
    });

    return false;
  } finally {
    session.captchaAnswer = undefined;

    // The relay has finished. Clear the active challenge,
    // but retain the last diagnostic message for the API.
    setView(session, "none");

    console.log("[CAPTCHA] Relay finished:", {
      sessionId: session.id,
      result,
      elapsedMs: Date.now() - startedAt,
      debug: session.captcha.debug,
    });
  }
}