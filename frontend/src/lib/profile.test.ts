import { describe, expect, it } from "vitest";

import type { RiskLevel } from "../api/types";
import { riskProfile, riskRuns, segmentAtMile } from "./profile";

function checkpoint(mile: number, level: RiskLevel) {
  return { mile, risk: { level } };
}

const route = {
  distance_mi: 100,
  checkpoints: [
    checkpoint(0, "low"),
    checkpoint(25, "low"),
    checkpoint(50, "severe"),
    checkpoint(75, "low"),
    checkpoint(100, "high"),
  ],
};

describe("riskProfile", () => {
  it("gives each checkpoint half the gap to each neighbour, from mile 0 to the end", () => {
    expect(riskProfile(route)).toEqual([
      { startMile: 0, endMile: 12.5, level: "low", checkpointIndex: 0 },
      { startMile: 12.5, endMile: 37.5, level: "low", checkpointIndex: 1 },
      { startMile: 37.5, endMile: 62.5, level: "severe", checkpointIndex: 2 },
      { startMile: 62.5, endMile: 87.5, level: "low", checkpointIndex: 3 },
      { startMile: 87.5, endMile: 100, level: "high", checkpointIndex: 4 },
    ]);
  });

  it("returns nothing for a route without checkpoints", () => {
    expect(riskProfile({ distance_mi: 10, checkpoints: [] })).toEqual([]);
  });
});

describe("riskRuns", () => {
  it("merges neighbouring segments of the same level so the strip draws without seams", () => {
    expect(riskRuns(riskProfile(route))).toEqual([
      { startMile: 0, endMile: 37.5, level: "low" },
      { startMile: 37.5, endMile: 62.5, level: "severe" },
      { startMile: 62.5, endMile: 87.5, level: "low" },
      { startMile: 87.5, endMile: 100, level: "high" },
    ]);
  });
});

describe("segmentAtMile", () => {
  const segments = riskProfile(route);

  it("finds the checkpoint that covers a mile", () => {
    expect(segmentAtMile({ segments, mile: 40 })?.checkpointIndex).toBe(2);
    expect(segmentAtMile({ segments, mile: 0 })?.checkpointIndex).toBe(0);
    expect(segmentAtMile({ segments, mile: 100 })?.checkpointIndex).toBe(4);
  });

  it("clamps miles outside the route to its ends", () => {
    expect(segmentAtMile({ segments, mile: -3 })?.checkpointIndex).toBe(0);
    expect(segmentAtMile({ segments, mile: 140 })?.checkpointIndex).toBe(4);
  });
});
