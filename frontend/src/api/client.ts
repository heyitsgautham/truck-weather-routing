import createClient from "openapi-fetch";

import {
  failedOutcome,
  plannedOutcome,
  rejectedOutcome,
  type PlanOutcome,
} from "../lib/planOutcome";
import { parsePhoton, photonUrl, type Place } from "../lib/places";
import type { paths } from "./schema";
import type { PlanRequest } from "./types";

const api = createClient<paths>();

export async function planTrip(request: PlanRequest): Promise<PlanOutcome> {
  try {
    const { data, error, response } = await api.POST("/api/trips/plan", { body: request });
    if (data !== undefined) return plannedOutcome(data);
    if (response.status === 400) return rejectedOutcome(error);
    return failedOutcome({ status: response.status, body: error });
  } catch {
    return {
      kind: "failed",
      detail: "Could not reach the Clearway server. Check your connection.",
    };
  }
}

export async function searchPlaces({
  query,
  signal,
}: {
  query: string;
  signal: AbortSignal;
}): Promise<Place[]> {
  const response = await fetch(photonUrl(query), { signal });
  if (!response.ok) throw new Error(`Place search failed with HTTP ${response.status}`);
  return parsePhoton(await response.json());
}
