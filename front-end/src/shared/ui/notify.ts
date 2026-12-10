import { toast } from "sonner";

/** Thin wrapper over sonner so views never call alert(). */
export const notify = {
  success: (m: string) => toast.success(m),
  error: (m: string) => toast.error(m),
  info: (m: string) => toast.info(m),
  warn: (m: string) => toast.warning(m),
  /** Runs a mutation and shows a success/error toast. Resolves to true when it succeeded. */
  async run(fn: () => Promise<unknown>, success?: string): Promise<boolean> {
    try { await fn(); if (success) toast.success(success); return true; }
    catch (e) { toast.error(e instanceof Error ? e.message : "خطایی رخ داد"); return false; }
  },
};
