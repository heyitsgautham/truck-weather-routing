import { describe, expect, it } from "vitest";

import { RISK, RISK_LEVELS, riskColorMatch } from "./risk";

describe("risk scale", () => {
  it("orders levels by the contract's heatmap index, 0 Low to 4 No Travel", () => {
    expect(RISK_LEVELS).toEqual(["low", "moderate", "high", "severe", "no_travel"]);
  });

  it("labels each level the way the driver reads it", () => {
    expect(RISK_LEVELS.map((level) => RISK[level].label)).toEqual([
      "Low",
      "Moderate",
      "High",
      "Severe",
      "No Travel",
    ]);
  });

  it("colours a map feature from the same palette", () => {
    expect(riskColorMatch(["get", "level"])).toEqual([
      "match",
      ["get", "level"],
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
    ]);
  });
});
