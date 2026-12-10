"use client";
import { useEffect, useMemo, useState } from "react";
import type { Paged } from "@/shared/ui/Pagination";

/** Client-side pagination (the backend returns full lists). Page is clamped when the list shrinks or `resetKey` changes. */
export function usePaged<T>(items: T[], size = 8, resetKey?: unknown): Paged<T> {
  const [page, setPage] = useState(1);
  const total = items.length, pageCount = Math.max(1, Math.ceil(total / size));
  useEffect(() => { setPage(1); }, [resetKey]);
  const p = Math.min(page, pageCount);
  const slice = useMemo(() => items.slice((p - 1) * size, p * size), [items, p, size]);
  return { items: slice, page: p, pageCount, total, setPage, from: total ? (p - 1) * size + 1 : 0, to: Math.min(p * size, total) };
}
