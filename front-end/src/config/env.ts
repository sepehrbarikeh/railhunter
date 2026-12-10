/** Server-side config (route handlers + middleware). API_URL is never exposed to the browser. */
export const API_URL = process.env.API_URL ?? "http://localhost:8080";
export const TOKEN_COOKIE = "token";
export const TOKEN_MAX_AGE = 60 * 60 * 24; // backend tokens live 24h
