import type { Station } from "@/features/stations/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export const stations = { list: () => unwrap(http.get<Station[]>(`${P}/stations`, { timeout: 10000 })) };
