import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export interface BotStatus {
  running: boolean; off_reason?: "timer" | "daily"; shutdown_at: string | null; remaining_seconds: number | null;
  daily_off_time: string; daily_on_time: string; next_change_at: string | null;
}
export type BotTimerBody = { shutdown_in_minutes: number } | { shutdown_at: string } | { clear: true } | { daily_off_time: string; daily_on_time: string } | { clear_daily: true };

export const bot = {
  get: () => unwrap(http.get<BotStatus>(`${P}/bot`)),
  set: (b: BotTimerBody) => unwrap(http.put<BotStatus>(`${P}/bot`, b)),
};
