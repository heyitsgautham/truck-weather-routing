import type { ExpressionSpecification } from "maplibre-gl";

import type { RiskLevel } from "../api/types";

// The risk scale is the only warm colour in the app. Everything that shows a level reads it here.
export const RISK: Record<RiskLevel, { label: string; color: string }> = {
  low: { label: "Low", color: "#4cc38a" },
  moderate: { label: "Moderate", color: "#f2cc4b" },
  high: { label: "High", color: "#f5913e" },
  severe: { label: "Severe", color: "#f0504a" },
  no_travel: { label: "No Travel", color: "#b07cff" },
};

// Index order matches the contract's heatmap levels, 0 Low to 4 No Travel.
export const RISK_LEVELS = [
  "low",
  "moderate",
  "high",
  "severe",
  "no_travel",
] as const satisfies readonly RiskLevel[];

export function riskColorMatch(level: ExpressionSpecification): ExpressionSpecification {
  return [
    "match",
    level,
    "low",
    RISK.low.color,
    "moderate",
    RISK.moderate.color,
    "high",
    RISK.high.color,
    "severe",
    RISK.severe.color,
    "no_travel",
    RISK.no_travel.color,
    RISK.low.color,
  ];
}
