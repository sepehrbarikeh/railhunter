export interface PublicUser { id: string; phone: string; first_name: string; last_name: string; is_admin: boolean; created_at: string; updated_at: string }

export interface RajaAccount { id: string; username: string; phone: string; is_active: boolean; in_use: boolean; last_used_at: string | null; created_at: string }

export interface MonitorSnapshot { status: "ready" | "degraded"; time: string; database: boolean; worker: boolean; scheduler: boolean; raja_provider: boolean; metrics: boolean; active_targets: number }

import type { Target } from "@/features/targets/types";
export interface TargetOwner { id: string; first_name: string; last_name: string; phone: string }
export interface AdminTarget { target: Target; user: TargetOwner | null }
