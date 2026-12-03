import type { components } from "./schema";

type Schemas = components["schemas"];

export type PlanRequest = Schemas["PlanRequest"];
export type PlanResponse = Schemas["Plan"];
export type Route = Schemas["Route"];
export type Checkpoint = Schemas["Checkpoint"];
export type Stop = Schemas["Stop"];
export type RiskLevel = Schemas["RiskLevel"];
export type DecidingFactor = Schemas["DecidingFactor"];
export type Heatmap = Schemas["Heatmap"];
export type ApiError = Schemas["Error"];
