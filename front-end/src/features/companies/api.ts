import type { Company } from "@/features/companies/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export const companies = { list: () => unwrap(http.get<Company[]>(`${P}/companies`)) };
