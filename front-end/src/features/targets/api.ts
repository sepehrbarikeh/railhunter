import type { Target, TargetPayload } from "@/features/targets/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

const u = (id: string) => `${P}/targets/${id}`;
export const targets = {
  list: () => unwrap(http.get<Target[]>(`${P}/targets`)),
  get: (id: string) => unwrap(http.get<Target>(u(id))),
  create: (b: TargetPayload) => unwrap(http.post<{ targets: Target[] }>(`${P}/targets`, b)),
  update: (id: string, b: TargetPayload) => unwrap(http.put<Target>(u(id), b)),
  remove: (id: string) => unwrap(http.delete(u(id))),
  pause: (id: string) => unwrap(http.post(`${u(id)}/pause`)),
  resume: (id: string) => unwrap(http.post(`${u(id)}/resume`)),
};
