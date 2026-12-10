import type { User } from "@/features/auth/types";
import { API_PREFIX as P, http, unwrap } from "@/shared/api/client";

export const auth = {
  /** Handled by the BFF: validates credentials and sets the HttpOnly token cookie. */
  login: (b: { phone: string; password: string }) => unwrap(http.post<{ user: User }>("/auth/login", b)),
  logout: () => unwrap(http.post("/auth/logout")),
  me: () => unwrap(http.get<User>(`${P}/auth/me`)),
};
