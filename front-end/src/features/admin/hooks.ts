"use client";
import useSWR from "swr";
import { adminTargets, monitor, rajaAccounts, users } from "@/features/admin/api";

export const useUsers = () => useSWR("admin-users", users.list);
export const useRajaAccounts = () => useSWR("admin-raja", rajaAccounts.list, { refreshInterval: 15_000 });
export const useMonitor = () => useSWR("admin-monitor", monitor.get, { refreshInterval: 10_000, keepPreviousData: true });
export const ADMIN_TARGETS_KEY = "admin-targets";
export const useAdminTargets = () => useSWR(ADMIN_TARGETS_KEY, adminTargets.list, { refreshInterval: 10_000, keepPreviousData: true });
