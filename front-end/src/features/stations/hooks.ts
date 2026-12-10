"use client";
import useSWR from "swr";
import { stations } from "@/features/stations/api";
import type { Station } from "@/features/stations/types";

export type StationsState = { list: Station[]; status: "loading" | "ready" | "error"; retry: () => void };

/** Stations rarely change: cached across pages, never refetched on focus; `retry` re-requests after a failure. */
export function useStations(): StationsState {
  const { data, error, isLoading, mutate } = useSWR("stations", stations.list, { revalidateOnFocus: false, dedupingInterval: 5 * 60_000 });
  return { list: data ?? [], status: data ? "ready" : error ? "error" : isLoading ? "loading" : "loading", retry: () => { void mutate(); } };
}
