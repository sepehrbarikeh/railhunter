import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export interface ServerStats {
  scope: "system" | "personal";
  stats: {
    success_pct: number | null; success_scope: "today" | "all"; success_series: number[];
    tickets: number; tickets_delta_pct: number | null; tickets_series: number[];
    active_targets: number; active_targets_series: number[]; active_users: number;
    avg_response_ms: number | null; response_series_ms: number[];
  };
}
export const dashboardApi = { stats: () => unwrap(http.get<ServerStats>(`${P}/dashboard/stats`)) };
