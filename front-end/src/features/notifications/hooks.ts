"use client";
import useSWR, { mutate } from "swr";
import { notifications } from "@/features/notifications/api";
import type { AppNotification } from "@/features/notifications/types";

export const NOTIF_KEY = "notifications";
/** Shared by the sidebar badge and the notifications page — one request, one cache, refreshed every 10s. */
export const useNotifications = () => useSWR(NOTIF_KEY, notifications.list, { refreshInterval: 10_000, keepPreviousData: true });

/** Optimistically marks notifications as read, then revalidates. */
export async function markRead(ids: string[]) {
  await mutate(
    NOTIF_KEY,
    async (cur?: AppNotification[]) => { await Promise.all(ids.map((id) => notifications.read(id))); return cur?.map((n) => (ids.includes(n.ID) ? { ...n, IsRead: true } : n)); },
    { optimisticData: (cur?: AppNotification[]) => (cur ?? []).map((n) => (ids.includes(n.ID) ? { ...n, IsRead: true } : n)), rollbackOnError: true, revalidate: true },
  );
}
