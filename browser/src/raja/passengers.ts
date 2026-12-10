
import type { Locator, Page } from "playwright";
import { sleep } from "../util.js";

export interface PassengerInput {
  type: "NORMAL" | "FEMALE" | "MALE";
  /** Foreign nationals enter a passport / foreign number instead of a national ID. */
  foreign?: boolean;
  /** Required for foreign nationals. */
  first_name?: string;
  last_name?: string;
  national_id: string;
  /** Jalali birth date: YYYY/MM/DD */
  birth_date: string;
}

const BLOCK_SELECTOR =
  'app-registerticket .passanger-registor[id^="passanger-registor-"]:has(input[title="روز/ماه/سال"])';

const FORM_TIMEOUT_MS = 15_000;

export const REGISTRATION_FORM_SELECTOR = BLOCK_SELECTOR;

export async function fillPassengers(
  page: Page,
  passengers: PassengerInput[],
  signal?: AbortSignal
): Promise<void> {
  if (passengers.length === 0) {
    throw new Error("no passengers to fill");
  }

  const blocks = page.locator(BLOCK_SELECTOR);

  await waitForBlocks(blocks, passengers.length, signal);

  for (const [index, passenger] of passengers.entries()) {
    if (signal?.aborted) {
      throw new Error("aborted");
    }

    try {
      await fillPassenger(blocks.nth(index), passenger);
    } catch (e) {
      throw new Error(
        `fill passenger ${index + 1}: ${(e as Error).message}`
      );
    }
  }
}

async function waitForBlocks(
  blocks: Locator,
  want: number,
  signal?: AbortSignal
): Promise<void> {
  const deadline = Date.now() + FORM_TIMEOUT_MS;

  for (;;) {
    if (signal?.aborted) {
      throw new Error("aborted");
    }

    const count = await blocks.count();

    if (count === want) return;

    if (count > want) {
      throw new Error(
        `too many passenger blocks: got ${count}, want ${want}`
      );
    }

    if (Date.now() >= deadline) {
      throw new Error(
        `timeout waiting for passenger forms: got ${count}, want ${want}`
      );
    }

    await sleep(200, signal);
  }
}

async function fillPassenger(
  block: Locator,
  passenger: PassengerInput
): Promise<void> {
  const foreign = passenger.foreign === true;

  if (foreign) {
    if (!passenger.national_id.trim()) throw new Error("passport / foreign number is required");
    if (!passenger.first_name?.trim() || !passenger.last_name?.trim()) throw new Error("first and last name are required for a foreign national");
  } else if (!/^\d{10}$/.test(passenger.national_id)) {
    throw new Error("national ID must be exactly 10 digits");
  }

  // Validate Jalali date format
  if (!/^\d{4}\/\d{2}\/\d{2}$/.test(passenger.birth_date)) {
    throw new Error("birth date must use YYYY/MM/DD format");
  }

  // Foreign passenger checkbox
  const foreignCheckbox = block.locator(
    'input[type="checkbox"][id^="chk-foreigner"]'
  );

  if (await foreignCheckbox.count()) {
    const shouldBeForeign = foreign;

    if ((await foreignCheckbox.first().isChecked()) !== shouldBeForeign) {
      // The real input is hidden behind a styled label: click the label.
      await block.locator('label.cbx[for^="chk-foreigner"]').first().click();
      await sleep(200);
    }
  }

  // Passenger type
  const typeSelect = block.locator(
    'select:has(option[value="9"])'
  );

  if (await typeSelect.count()) {
    if (!(await typeSelect.first().isDisabled())) {
      await typeSelect.first().selectOption("1");
    }
  }

  // Foreign nationals must enter their first and last name before the ID.
  if (foreign) {
    await fillNamed(block, "نام خانوادگی", passenger.last_name!.trim());
    await fillNamed(block, "نام", passenger.first_name!.trim());
  }

  // National ID
  const nationalIdInput = block.locator(
    '.input-group:has(.input-group-text:has-text("کد ملی/شماره پاسپورت")) input'
  );

  await nationalIdInput.first().fill(passenger.national_id);

  // Birth date
  const birthDateInput = block.locator(
    'input[title="روز/ماه/سال"]'
  );

  await birthDateInput.first().fill(passenger.birth_date);

  // Iranians: Raja may leave the name boxes empty (and then rejects the reservation). Fill them
  // when they are editable and still empty; if Raja disabled or pre-filled them, leave them alone.
  if (!foreign) {
    await fillNameIfEditable(block, "نام خانوادگی", passenger.last_name);
    await fillNameIfEditable(block, "نام", passenger.first_name);
  }
}

async function fillNameIfEditable(block: Locator, label: string, value?: string): Promise<void> {
  const name = value?.trim();
  if (!name) return;
  const input = block.locator(`.input-group:has(.input-group-text:text-is("${label}")) input`).first();
  try {
    if (!(await input.count())) return;
    if (!(await input.isVisible()) || !(await input.isEditable())) return;
    if ((await input.inputValue()).trim()) return;
    await input.fill(name);
  } catch {
    // never fail the reservation because of an optional name box
  }
}

/** Fills the text box whose label is exactly `label` (the field appears once the foreign box is ticked). */
async function fillNamed(block: Locator, label: string, value: string): Promise<void> {
  const input = block.locator(`.input-group:has(.input-group-text:text-is("${label}")) input`).first();
  try {
    await input.waitFor({ state: "visible", timeout: 5_000 });
  } catch {
    throw new Error(`the "${label}" field did not appear for the foreign passenger`);
  }
  await input.fill(value);
}
