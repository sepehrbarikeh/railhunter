export interface ReadyResponse { status: "ready" | "not_ready"; checks?: Record<string, boolean>; metrics?: boolean; time?: string }
