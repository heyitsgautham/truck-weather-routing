import { describe, expect, it } from "vitest";

import type { PlanResponse, Route } from "../api/types";
import { failedOutcome, plannedOutcome, rejectedOutcome } from "./planOutcome";

function route(id: string): Route {
  return {
    id,
    polyline6: "",
    distance_mi: 100,
    driving_s: 3600,
    total_s: 3600,
    arrival_at: "2026-12-04T09:32:00-06:00",
    checkpoints: [],
    stops: [],
    miles_by_level: { low: 100, moderate: 0, high: 0, severe: 0, no_travel: 0 },
    average_risk: 0,
    positions_by_hour: [],
  };
}

function plan(recommendation: PlanResponse["recommendation"]): PlanResponse {
  return {
    departure_at: "2026-12-03T18:45:00-06:00",
    routes: [route("A"), route("B")],
    recommendation,
    heatmap: { spacing_deg: 0.25, nodes: [] },
    routes_complete: true,
  };
}

describe("plannedOutcome", () => {
  it("resolves the recommended route and the runner-up", () => {
    const outcome = plannedOutcome(
      plan({ route_id: "B", deciding_factor: "severe_miles", runner_up_id: "A" }),
    );
    expect(outcome.kind).toBe("planned");
    if (outcome.kind !== "planned") return;
    expect(outcome.recommended.id).toBe("B");
    expect(outcome.runnerUp?.id).toBe("A");
  });

  it("has no runner-up when the router found one route", () => {
    const outcome = plannedOutcome(
      plan({ route_id: "A", deciding_factor: "only_route", runner_up_id: null }),
    );
    expect(outcome.kind === "planned" && outcome.runnerUp).toBeNull();
  });

  it("refuses a plan whose recommendation names a route it does not include", () => {
    expect(
      plannedOutcome(plan({ route_id: "C", deciding_factor: "tie", runner_up_id: "A" })),
    ).toEqual({ kind: "failed", detail: "The server sent an incomplete plan. Try again." });
  });
});

describe("rejectedOutcome", () => {
  it("puts each message under its field", () => {
    expect(
      rejectedOutcome({
        departure_at: ["Departure must be within the next 7 days."],
        load_weight_lb: ["Ensure this value is less than or equal to 80000."],
      }),
    ).toEqual({
      kind: "invalid",
      fields: {
        departure_at: "Departure must be within the next 7 days.",
        load_weight_lb: "Ensure this value is less than or equal to 80000.",
      },
      general: [],
    });
  });

  it("joins several messages for one field", () => {
    expect(rejectedOutcome({ origin: ["First problem.", "Second problem."] })).toMatchObject({
      fields: { origin: "First problem. Second problem." },
    });
  });

  it("lifts messages from a nested field up to the field the driver sees", () => {
    expect(
      rejectedOutcome({ origin: { lat: ["Ensure this value is less than 90."] } }),
    ).toMatchObject({ fields: { origin: "Ensure this value is less than 90." } });
  });

  it("keeps messages for unknown keys as general errors", () => {
    expect(
      rejectedOutcome({ non_field_errors: ["Origin and destination are the same place."] }),
    ).toEqual({
      kind: "invalid",
      fields: {},
      general: ["Origin and destination are the same place."],
    });
  });

  it("falls back to a general message when the body has no messages", () => {
    expect(rejectedOutcome("Bad Request")).toEqual({
      kind: "invalid",
      fields: {},
      general: ["The server rejected this trip."],
    });
  });
});

describe("failedOutcome", () => {
  it("offers a retry when a provider failed", () => {
    expect(
      failedOutcome({ status: 502, body: { detail: "Routing service unavailable. Try again." } }),
    ).toEqual({ kind: "failed", detail: "Routing service unavailable. Try again." });
    expect(
      failedOutcome({
        status: 503,
        body: { detail: "Weather limit reached, try again in a minute" },
      }),
    ).toEqual({ kind: "failed", detail: "Weather limit reached, try again in a minute" });
  });

  it("sends the driver back to the form when the trip cannot be routed", () => {
    const detail =
      "Origin and destination must be within 930 miles of each other in a straight line.";
    expect(failedOutcome({ status: 422, body: { detail } })).toEqual({
      kind: "unroutable",
      detail,
    });
  });

  it("names the status when the body has no detail", () => {
    expect(failedOutcome({ status: 500, body: "<html>Internal Server Error</html>" })).toEqual({
      kind: "failed",
      detail: "The server could not plan this trip (HTTP 500). Try again.",
    });
  });
});
