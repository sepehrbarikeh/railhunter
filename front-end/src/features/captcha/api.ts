import type { CaptchaView, PendingCaptcha } from "@/features/captcha/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export const captchas = {
  pending: () => unwrap(http.get<PendingCaptcha[]>(`${P}/captchas`)),
  /** `known` = id of the challenge already on screen: the server then leaves the pictures out. */
  view: (targetId: string, known?: string) => unwrap(http.get<CaptchaView>(`${P}/targets/${targetId}/captcha`, { params: known ? { known } : undefined })),
  solve: (targetId: string, challengeId: string, selected: number[]) => unwrap(http.post(`${P}/targets/${targetId}/captcha`, { challenge_id: challengeId, selected })),
};
