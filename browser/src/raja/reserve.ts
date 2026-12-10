
import { errMessage } from "../util.js";
import type { Session } from "../session.js";

import {
  confirmInformation,
  continuePurchase,
  continueReservation,
  fillContact,
  verifyTripSummary,
} from "./checkout.js";

import { fillPassengers, type PassengerInput } from "./passengers.js";
import { waitForPaymentStage } from "./paymentStage.js";
import { selectTrainForReservation, type TrainRef } from "./train.js";
import { relayCaptcha } from "./captchaRelay.js";

export interface ReserveInput {
  train: TrainRef;
  passengers: PassengerInput[];
  captcha_wait_seconds: number;
  /** Kept for API compatibility; the Raja bank-selection page remains open. */
  hold_seconds: number;
}

export async function runReservation(
  session: Session,
  input: ReserveInput,
): Promise<void> {
  const { page } = session;
  const signal = session.abort.signal;

  const fail = (error: string, error_code?: string) => {
    session.reservation = {
      state: "failed",
      error,
      error_code,
    };
  };

  session.reservation = { state: "running" };
  session.paymentHandoff = undefined;

  try {
    await stage("select train", () =>
      selectTrainForReservation(page, input.train),
    );

    await stage("continue reservation", () =>
      continueReservation(page),
    );

    await stage("fill passengers", () =>
      fillPassengers(page, input.passengers, signal),
    );

    await stage("fill contact", () =>
      fillContact(page, session.account.phone),
    );

    await stage("confirm information", () =>
      confirmInformation(page),
    );

    await stage("verify trip", () =>
      verifyTripSummary(page, input.train),
    );

    page.on("response", (response) => {
      try {
        const request = response.request();
        if (
          response.url().includes("raja.ir") &&
          (request.method() !== "GET" || response.status() >= 400)
        ) {
          console.log("[RAJA RESPONSE]", { method: request.method(), status: response.status() });
        }
      } catch {
        // the page was closed while the event was delivered
      }
    });

    await stage("continue purchase", () =>
      continuePurchase(page, signal),
    );

    session.reservation = { state: "captcha_required" };

    // The picture challenge is shown to the person in the web app; their
    // answer is clicked here. A rejected answer brings a new challenge, so
    // this keeps going until Raja accepts or the time is over.
    let captchaOk = false;
    try {
      captchaOk = await relayCaptcha(session, input.captcha_wait_seconds * 1000, signal);
    } catch (error) {
      if (signal.aborted) {
        fail("reservation cancelled", "cancelled");
        return;
      }
      throw error;
    }
    if (!captchaOk) {
      fail("The captcha was not solved in time", "captcha_timeout");
      return;
    }

    // Captcha accepted: wait for the bank list / gateway, in any page of the session.
    const reached = await waitForPaymentStage(session.context, input.captcha_wait_seconds * 1000, signal);

    if (!reached) {
      fail(
        "The bank-selection page was not reached in time",
        "payment_page_timeout",
      );
      return;
    }

    const paymentUrl = reached.url;

    // Keep this target's state in its own Session object. Never write a shared
    // storage-state file: concurrent reservations could overwrite each other.
    session.paymentHandoff = {
      payment_url: paymentUrl,
      storage_state: await session.context.storageState(),
    };

    console.log("[RESERVATION] Raja bank-selection page reached", {
      url: paymentUrl,
      pathname: safePathname(paymentUrl),
      title: await page.title(),
      detection: reached.how,
    });


    session.reservation = {
      state: "payment_ready",
      payment_url: paymentUrl,
    };

    await session.context.close().catch(() => undefined);

  } catch (error) {
    if (signal.aborted) {
      fail("reservation cancelled", "cancelled");
    } else {
      fail(errMessage(error));
    }
  }
}

function safePathname(rawUrl: string): string {
  try {
    return new URL(rawUrl).pathname;
  } catch {
    return "unknown";
  }
}

async function stage<T>(
  name: string,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new Error(`${name}: ${errMessage(error)}`);
  }
}
