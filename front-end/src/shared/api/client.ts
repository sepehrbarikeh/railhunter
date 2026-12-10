import axios, { AxiosError } from "axios";

/**
 * Every request goes through this axios instance to the Next BFF (/api).
 * The BFF reads the HttpOnly `token` cookie, adds the Bearer header and forwards to the Go backend,
 * so the token is never reachable from JavaScript.
 */
export const http = axios.create({ baseURL: "/api", timeout: 15000 });
export const API_PREFIX = "/proxy/api/v1";

export class ApiClientError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
    this.name = "ApiClientError";
  }
}

http.interceptors.response.use(
  (r) => r,
  (err: AxiosError<{ error?: { code?: string; message?: string } }>) => {
    const msg = err.response?.data?.error?.message ?? (err.code === "ERR_NETWORK" ? "ارتباط با سرور برقرار نشد" : err.message);
    return Promise.reject(new ApiClientError(msg, err.response?.status, err.response?.data?.error?.code));
  },
);

export const unwrap = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);
