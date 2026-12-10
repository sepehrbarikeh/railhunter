"use client";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { health, ready } from "@/features/system/api";

/** Round-trip time of the health endpoint, sampled every 15s; keeps the last 12 samples for the sparkline. */
export function useLatency() {
  const [samples, setSamples] = useState<number[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const ping = async () => {
      const t0 = performance.now();
      try { await health(); if (alive.current) setSamples((s) => [...s.slice(-11), Math.round(performance.now() - t0)]); } catch { /* shown by the status card */ }
    };
    void ping();
    const id = setInterval(ping, 15_000);
    return () => { alive.current = false; clearInterval(id); };
  }, []);
  const avg = samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : null;
  return { samples, avg };
}

export type SystemState = "ok" | "degraded" | "down" | "loading";
export function useSystemState(): SystemState {
  const opt = { refreshInterval: 15_000, shouldRetryOnError: false } as const;
  const { data: h, error: hE } = useSWR("sys-health", health, opt);
  const { data: r, error: rE } = useSWR("sys-ready", ready, opt);
  if (hE) return "down";
  if (rE || (r && r.status !== "ready")) return "degraded";
  if (h?.status === "ok" && r?.status === "ready") return "ok";
  return "loading";
}
