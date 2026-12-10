"use client";
import useSWR, { mutate } from "swr";
import { targets } from "@/features/targets/api";

export const TARGETS_KEY = "targets";
/** Targets list, revalidated every 10s (paused while the tab is hidden), on focus and on reconnect. */
export const useTargets = () => useSWR(TARGETS_KEY, targets.list, {
  refreshInterval: 1_000,
  keepPreviousData: true,
  revalidateOnFocus: true,
});
export const refreshTargets = () => mutate(TARGETS_KEY);
export const useTarget = (id: string) => useSWR(["target", id], () => targets.get(id), { refreshInterval: 10_000 });
