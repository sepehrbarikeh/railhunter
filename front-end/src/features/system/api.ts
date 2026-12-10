import type { ReadyResponse } from "@/features/system/types";
import { http, unwrap } from "@/shared/api/client";

export const health = () => unwrap(http.get<{ status: string }>("/proxy/health"));
export const ready = () => unwrap(http.get<ReadyResponse>("/proxy/ready"));
export const metricsText = () =>
  unwrap(http.get<string>("/proxy/metrics", { responseType: "text", transformResponse: (x) => x }))
    .catch((e: Error) => { throw new Error(/404/.test(e.message) ? "متریک‌ها در سرور غیرفعال است" : e.message); });
