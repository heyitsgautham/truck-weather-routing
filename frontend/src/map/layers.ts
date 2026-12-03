import type { Route } from "../api/types";
import type { LngLat } from "../lib/geometry";

export type MapRoute = Route & { coordinates: LngLat[] };

export const CHECKPOINT_SOURCE = "checkpoints";
export const CHECKPOINT_LAYERS = ["checkpoints-alternate", "checkpoints-selected"];
export const ROUTE_LAYERS = ["route-alternate", "route-core"];
