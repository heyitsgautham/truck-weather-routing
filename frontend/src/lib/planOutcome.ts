import { z } from "zod/mini";

import type { ApiError, PlanRequest, PlanResponse, Route } from "../api/types";

export type FieldErrors = Partial<Record<keyof PlanRequest, string>>;

export type PlanOutcome =
  | { kind: "planned"; plan: PlanResponse; recommended: Route; runnerUp: Route | null }
  | { kind: "invalid"; fields: FieldErrors; general: string[] }
  | { kind: "unroutable"; detail: string }
  | { kind: "failed"; detail: string };

export function plannedOutcome(plan: PlanResponse): PlanOutcome {
  const { route_id, runner_up_id } = plan.recommendation;
  const recommended = plan.routes.find((route) => route.id === route_id);
  const runnerUp =
    runner_up_id === null ? null : plan.routes.find((route) => route.id === runner_up_id);
  if (recommended === undefined || runnerUp === undefined) {
    return { kind: "failed", detail: "The server sent an incomplete plan. Try again." };
  }
  return { kind: "planned", plan, recommended, runnerUp };
}

const PLAN_FIELDS: Record<keyof PlanRequest, true> = {
  origin: true,
  destination: true,
  departure_at: true,
  load_weight_lb: true,
  sample_interval_mi: true,
};

function isPlanField(key: string): key is keyof PlanRequest {
  return Object.hasOwn(PLAN_FIELDS, key);
}

// DRF nests a serializer's errors under its field, e.g. {origin: {lat: [...]}}. The driver sees
// one "Origin" field, so every message below a key belongs to that key.
function messagesIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(messagesIn);
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(messagesIn);
  return [];
}

export function rejectedOutcome(body: unknown): PlanOutcome {
  const fields: FieldErrors = {};
  const general: string[] = [];
  const entries =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? Object.entries(body)
      : [["", Array.isArray(body) ? body : []] as const];
  for (const [key, value] of entries) {
    const messages = messagesIn(value);
    if (messages.length === 0) continue;
    if (isPlanField(key)) fields[key] = messages.join(" ");
    else general.push(...messages);
  }
  if (Object.keys(fields).length === 0 && general.length === 0) {
    general.push("The server rejected this trip.");
  }
  return { kind: "invalid", fields, general };
}

// 422, 502 and 503 send the contract's Error body. A proxy in front of the server may not.
const serviceError: z.ZodMiniType<ApiError> = z.object({ detail: z.string() });

// A 422 means no truck route exists for this input, so only a different trip can succeed.
// Anything else is a provider or server failure that a retry may clear.
export function failedOutcome({ status, body }: { status: number; body: unknown }): PlanOutcome {
  const parsed = serviceError.safeParse(body);
  const detail = parsed.success
    ? parsed.data.detail
    : `The server could not plan this trip (HTTP ${status}). Try again.`;
  return status === 422 ? { kind: "unroutable", detail } : { kind: "failed", detail };
}
