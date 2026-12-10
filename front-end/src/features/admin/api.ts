import type { AdminTarget, MonitorSnapshot, PublicUser, RajaAccount } from "@/features/admin/types";
import type { Target } from "@/features/targets/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

type RajaBody = { username: string; password: string; phone: string; is_active: boolean };
export const users = {
  list: () => unwrap(http.get<PublicUser[]>(`${P}/users`)),
  create: (b: { first_name: string; last_name: string; phone: string; password: string; is_admin: boolean }) => unwrap(http.post<PublicUser>(`${P}/users`, b)),
  /** Deletes the user together with their targets, passengers and notifications. */
  remove: (id: string) => unwrap(http.delete(`${P}/users/${id}`)),
};
/** Targets of all users, each with its owner (admin only). */
export const adminTargets = { list: () => unwrap(http.get<AdminTarget[]>(`${P}/admin/targets`)) };
export type { Target };
export const rajaAccounts = {
  list: () => unwrap(http.get<RajaAccount[]>(`${P}/raja-accounts`)),
  create: (b: RajaBody) => unwrap(http.post<RajaAccount>(`${P}/raja-accounts`, b)),
  update: (id: string, b: Partial<RajaBody>) => unwrap(http.put<RajaAccount>(`${P}/raja-accounts/${id}`, b)),
  remove: (id: string) => unwrap(http.delete(`${P}/raja-accounts/${id}`)),
};
export const monitor = { get: () => unwrap(http.get<MonitorSnapshot>(`${P}/monitor`)) };
