import { describe, expect, it } from "vitest";

import { routeTimeline } from "./timeline";

const checkpoint = (mile: number, eta: string) => ({ mile, eta });
const stop = (mile: number, starts_at: string) => ({ mile, starts_at });

describe("routeTimeline", () => {
  it("interleaves stops between checkpoints in time order", () => {
    const entries = routeTimeline({
      checkpoints: [
        checkpoint(0, "2026-12-04T06:00:00-06:00"),
        checkpoint(25, "2026-12-04T06:25:00-06:00"),
        checkpoint(50, "2026-12-04T07:40:00-06:00"),
      ],
      stops: [stop(40, "2026-12-04T06:50:00-06:00")],
    });
    expect(entries.map((entry) => [entry.kind, entry.item.mile])).toEqual([
      ["checkpoint", 0],
      ["checkpoint", 25],
      ["stop", 40],
      ["checkpoint", 50],
    ]);
  });

  it("lists the checkpoint before a stop that starts at the same moment", () => {
    const entries = routeTimeline({
      checkpoints: [checkpoint(50, "2026-12-04T07:00:00-06:00")],
      stops: [stop(50, "2026-12-04T07:00:00-06:00")],
    });
    expect(entries.map((entry) => entry.kind)).toEqual(["checkpoint", "stop"]);
  });

  it("keeps each checkpoint's index for the map", () => {
    const entries = routeTimeline({
      checkpoints: [
        checkpoint(0, "2026-12-04T06:00:00-06:00"),
        checkpoint(25, "2026-12-04T06:25:00-06:00"),
      ],
      stops: [],
    });
    expect(entries.map((entry) => entry.kind === "checkpoint" && entry.index)).toEqual([0, 1]);
  });
});
