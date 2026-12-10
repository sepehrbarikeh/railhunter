/** A reservation that waits for a person to solve Raja's picture captcha. */
export interface PendingCaptcha { target_id: string; user_id: string; origin_name: string; destination_name: string; since: string }

export interface CaptchaChallenge {
  /** Changes whenever Raja shows a different challenge. */
  id: string;
  /** The instruction, e.g. «تصاویر شامل توپ گلف را انتخاب کنید.» */
  guide: string;
  /** Data URIs of the tiles in order (index = tile number). Empty when `images_omitted`. */
  images: string[];
}

export interface CaptchaView {
  state: "none" | "waiting" | "challenge" | "submitted";
  challenge?: CaptchaChallenge;
  images_omitted?: boolean;
  /** What the server's browser currently sees (for troubleshooting while no challenge is shown). */
  debug?: string;
  updated_at: number;
}
