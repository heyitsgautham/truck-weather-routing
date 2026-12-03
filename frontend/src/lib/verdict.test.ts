import { describe, expect, it } from "vitest";

import type { DecidingFactor } from "../api/types";
import { verdict, type RouteRisk } from "./verdict";

function route(id: string, overrides: Partial<RouteRisk> = {}): RouteRisk {
  return {
    id,
    miles_by_level: { low: 900, moderate: 66, high: 0, severe: 0, no_travel: 0 },
    average_risk: 0.1,
    total_s: 25 * 3600 + 32 * 60,
    ...overrides,
  };
}

function levels(miles: Partial<RouteRisk["miles_by_level"]>): RouteRisk["miles_by_level"] {
  return { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0, ...miles };
}

describe("verdict for a safe plan", () => {
  const cases: [DecidingFactor, RouteRisk, RouteRisk, string][] = [
    [
      "no_travel_miles",
      route("B", { miles_by_level: levels({ severe: 80 }) }),
      route("A", { miles_by_level: levels({ no_travel: 10 }) }),
      "Fewest No Travel miles: 0 vs 10 on Route A.",
    ],
    [
      "severe_miles",
      route("B", { miles_by_level: levels({ high: 60 }) }),
      route("A", { miles_by_level: levels({ severe: 40 }) }),
      "Fewest Severe miles: 0 vs 40 on Route A.",
    ],
    [
      "high_miles",
      route("B", { miles_by_level: levels({ high: 10 }) }),
      route("C", { miles_by_level: levels({ high: 20 }) }),
      "Fewest High miles: 10 vs 20 on Route C.",
    ],
    [
      "average_risk",
      route("B", { average_risk: 0 }),
      route("A", { average_risk: 0.5 }),
      "Lowest average risk: 0.0 vs 0.5 on Route A.",
    ],
    [
      "travel_time",
      route("B", { total_s: 10 * 3600 }),
      route("A", { total_s: 11 * 3600 + 5 * 60 }),
      "Shortest total time: 10 h vs 11 h 5 m on Route A.",
    ],
    ["tie", route("A"), route("B"), "Route B ties it on every measure, so the first listed wins."],
  ];

  it.each(cases)("explains a %s decision against the runner-up", (factor, best, runnerUp, why) => {
    expect(verdict({ recommended: best, runnerUp, factor })).toEqual({
      tone: "safe",
      headline: `Route ${best.id} recommended`,
      detail: why,
    });
  });

  it("shows two different totals when one whole minute decides on travel time", () => {
    const best = route("B", { total_s: 10 * 3600 });
    const runnerUp = route("A", { total_s: 10 * 3600 + 30 });
    expect(verdict({ recommended: best, runnerUp, factor: "travel_time" }).detail).toBe(
      "Shortest total time: 10 h vs 10 h 1 m on Route A.",
    );
  });

  it("explains a win by seconds when both totals read the same", () => {
    const best = route("B", { total_s: 3601 });
    const runnerUp = route("A", { total_s: 3602 });
    expect(verdict({ recommended: best, runnerUp, factor: "travel_time" }).detail).toBe(
      "Same risk, and under a minute faster than Route A.",
    );
  });

  it("says when the router found a single route", () => {
    expect(verdict({ recommended: route("A"), runnerUp: null, factor: "only_route" })).toEqual({
      tone: "safe",
      headline: "Route A recommended",
      detail: "It is the only truck route in this plan.",
    });
  });
});

describe("verdict when the best route still crosses No Travel weather", () => {
  const unsafe = {
    tone: "unsafe",
    headline: "No route is safe at this departure time",
  } as const;

  it("says no route is safe and gives the deciding factor against the runner-up", () => {
    const best = route("B", { miles_by_level: levels({ low: 956, no_travel: 10 }) });
    const runnerUp = route("A", { miles_by_level: levels({ no_travel: 40 }) });
    expect(verdict({ recommended: best, runnerUp, factor: "no_travel_miles" })).toEqual({
      ...unsafe,
      detail:
        "Route B ranks first. Fewest No Travel miles: 10 vs 40 on Route A. Try a later departure.",
    });
  });

  it("does not claim less No Travel distance when the routes tie on it", () => {
    const best = route("B", {
      miles_by_level: levels({ no_travel: 805 }),
      total_s: 25 * 3600 + 8 * 60,
    });
    const runnerUp = route("A", {
      miles_by_level: levels({ no_travel: 805 }),
      total_s: 25 * 3600 + 9 * 60,
    });
    expect(verdict({ recommended: best, runnerUp, factor: "travel_time" })).toEqual({
      ...unsafe,
      detail:
        "Route B ranks first. Shortest total time: 25 h 8 m vs 25 h 9 m on Route A. Try a later departure.",
    });
  });

  it("names the distance on a single route", () => {
    const only = route("A", { miles_by_level: levels({ no_travel: 25 }) });
    expect(verdict({ recommended: only, runnerUp: null, factor: "only_route" })).toEqual({
      ...unsafe,
      detail: "Route A crosses 25 mi of No Travel weather. Try a later departure.",
    });
  });
});
