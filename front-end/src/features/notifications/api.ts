import type { AppNotification } from "@/features/notifications/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export const notifications = {
  list: () => unwrap(http.get<AppNotification[]>(`${P}/notifications`)),
  read: (id: string) => unwrap(http.post(`${P}/notifications/${id}/read`)),
};
