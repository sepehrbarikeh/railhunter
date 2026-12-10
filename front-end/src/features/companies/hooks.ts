"use client";
import useSWR from "swr";
import { companies } from "@/features/companies/api";

export const useCompanies = () => useSWR("companies", companies.list, { revalidateOnFocus: false, dedupingInterval: 60_000 });
