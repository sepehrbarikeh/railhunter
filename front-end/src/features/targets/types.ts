import type { PassengerPayload, PassengerType } from "@/features/passengers/types";

export type TargetStatus = "SCHEDULED" | "ACTIVE" | "STOPPED" | "RESERVED" | "COMPLETED" | "FAILED";

export interface Target {
  ID: string; OriginName: string; DestinationName: string;
  /** Instants (RFC3339). The search window is [SearchFrom, SearchTo]; times are Tehran. */
  SearchFrom: string; SearchTo: string;
  /** When a SCHEDULED target starts hunting. */
  StartAt?: string | null;
  PassengerCount: number; PassengerType: PassengerType; CharterCoupe: boolean; MaxPrice: number; Status: TargetStatus;
  WagonTypes?: string[] | null; CompanyIDs?: string[] | null;
  /** Bank gateway link, set when Status is RESERVED. */
  PaymentURL?: string;
  /** Server-enforced end of the ten-minute reservation/payment window. */
  PaymentExpiresAt?: string | null;
  /** Last change (used as "last run" in the dashboard). */
  UpdatedAt?: string;
  CreatedAt?: string;
}

export interface TargetPayload {
  origin_name: string; destination_name: string; search_from: string; search_to: string;
  /** Optional start time; empty = start now. */
  start_at?: string;
  passenger_type: PassengerType; charter_coupe: boolean; max_price: number; company_ids: string[]; wagon_types?: string[];
}

export interface TargetCreatePayload extends TargetPayload { passengers: PassengerPayload[] }
