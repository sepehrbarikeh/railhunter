"use client";
import useSWR, { mutate } from "swr";
import { savedPassengers } from "@/features/passengers/api";
import type { SavedPassenger } from "@/features/passengers/types";

const KEY = "saved-passengers";
/** The user's remembered passengers, newest first. A failed load simply shows an empty picker. */
export const useSavedPassengers = () => useSWR<SavedPassenger[]>(KEY, savedPassengers.list, { revalidateOnFocus: false, shouldRetryOnError: false });
export const refreshSavedPassengers = () => mutate(KEY);
