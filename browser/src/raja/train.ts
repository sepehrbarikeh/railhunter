import type { Page } from "playwright";

const TARGET_ATTR = "data-railhunter-target";

export interface TrainRef {
  train_number: number;
  wagon_name: string;
  exit_time: string;
}

/**
 * Runs in the page. Marks (data-railhunter-target="1") the reserve button of
 * the wanted train: it walks up from every enabled reserve button to the
 * smallest ancestor that contains only that button and accepts it when the
 * ancestor text contains the train number (and, in the first pass, the wagon
 * name). Persian/Arabic digits are normalised first.
 */
function markTrainButton([num, wagon, attr]: [string, string, string]): boolean {
  const norm = (s: string) =>
    (s || "")
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[‌‏‎]/g, "")
      .replace(/\s+/g, " ");

  document.querySelectorAll("[" + attr + "]").forEach((e) => e.removeAttribute(attr));

  const numRe = new RegExp("(^|\\D)" + num + "(\\D|$)");
  const wagonNorm = norm(wagon).trim();
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("button.lock-btn")).filter(
    (b) => !b.disabled,
  );
  const passes = wagonNorm ? [true, false] : [false];

  for (const requireWagon of passes) {
    for (const button of buttons) {
      let el = button.parentElement;
      while (el && el !== document.body) {
        if (el.querySelectorAll("button.lock-btn").length > 1) break;
        const text = norm(el.innerText);
        if (numRe.test(text) && (!requireWagon || text.includes(wagonNorm))) {
          button.setAttribute(attr, "1");
          return true;
        }
        el = el.parentElement;
      }
    }
  }
  return false;
}

/** Clicks the reserve button of the train that matched the target. */
export async function selectTrainForReservation(page: Page, train: TrainRef): Promise<void> {
  await page.locator("button.lock-btn").first().waitFor();

  const found = await page.evaluate(markTrainButton, [
    String(train.train_number),
    train.wagon_name,
    TARGET_ATTR,
  ] as [string, string, string]);

  if (!found) {
    // Never fall back to "the first button": that could book a different
    // train, company or price than the one that matched the target.
    throw new Error(`matched train not found on the results page: train=${train.train_number} wagon="${train.wagon_name}"`);
  }

  const button = page.locator(`button.lock-btn[${TARGET_ATTR}="1"]`);
  await button.waitFor();
  await button.click();
}
