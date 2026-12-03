import { describe, expect, it } from "vitest";

import {
  escalationReason,
  formatDuration,
  formatMile,
  formatMiles,
  formatRate,
  formatWeight,
  formatWind,
  stopLabel,
} from "./format";

describe("formatMiles", () => {
  it("rounds to whole miles with a thousands separator", () => {
    expect(formatMiles(965.6)).toBe("966 mi");
    expect(formatMiles(1204.2)).toBe("1,204 mi");
    expect(formatMiles(0)).toBe("0 mi");
  });
});

describe("formatMile", () => {
  it("names a position along the route", () => {
    expect(formatMile(0)).toBe("Mile 0");
    expect(formatMile(249.6)).toBe("Mile 250");
    expect(formatMile(1204.2)).toBe("Mile 1,204");
  });
});

describe("formatDuration", () => {
  it.each([
    [15 * 3600 + 2 * 60, "15 h 2 m"],
    [25 * 3600 + 32 * 60 + 20, "25 h 32 m"],
    [10 * 3600, "10 h"],
    [45 * 60, "45 m"],
    [59 * 60 + 40, "1 h"],
    [0, "0 m"],
  ])("formats %d seconds as %s", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

const rain = (inchesPerHour: number) => formatRate({ inchesPerHour, kind: "rain" });
const snow = (inchesPerHour: number) => formatRate({ inchesPerHour, kind: "snow" });

describe("formatDuration rounding", () => {
  it("rounds a half minute up, the way the server compares travel time", () => {
    expect(formatDuration(10 * 3600 + 30)).toBe("10 h 1 m");
    expect(formatDuration(10 * 3600 + 29)).toBe("10 h");
  });
});

describe("weather values", () => {
  it("shows wind to a tenth and rain and snow to a hundredth", () => {
    expect(formatWind(34.6)).toBe("34.6 mph");
    expect(formatWind(8)).toBe("8.0 mph");
    expect(rain(0.12)).toBe("0.12 in/hr");
    expect(rain(0)).toBe("0.00 in/hr");
  });

  it("never rounds a value up across a risk band edge", () => {
    expect(formatWind(24.99)).toBe("24.9 mph");
    expect(formatWind(34.96)).toBe("34.9 mph");
    expect(rain(0.0999)).toBe("0.09 in/hr");
    expect(rain(0.2499)).toBe("0.24 in/hr");
  });

  it("keeps exact values exact despite binary floating point", () => {
    expect(formatWind(35)).toBe("35.0 mph");
    expect(formatWind(41.3)).toBe("41.3 mph");
    expect(rain(0.29)).toBe("0.29 in/hr");
    expect(rain(1.1)).toBe("1.10 in/hr");
  });
});

describe("rates at an exclusive No Travel edge", () => {
  it("shows a thousandth when rain just above 1.00 in/hr would read as 1.00", () => {
    expect(rain(1.003)).toBe("1.003 in/hr");
    expect(rain(1)).toBe("1.00 in/hr");
  });

  it("shows snow just above 3.00 in/hr as above it", () => {
    expect(snow(3.002)).toBe("3.002 in/hr");
    expect(snow(3)).toBe("3.00 in/hr");
  });

  it("never shows a value above the edge as the edge, even below a thousandth over", () => {
    expect(rain(1.0004)).toBe("1.001 in/hr");
  });

  it("applies each edge only to its own kind", () => {
    expect(snow(1.003)).toBe("1.00 in/hr");
    expect(rain(3.002)).toBe("3.00 in/hr");
  });
});

describe("formatWeight", () => {
  it("groups thousands", () => {
    expect(formatWeight(42000)).toBe("42,000 lb");
    expect(formatWeight(0)).toBe("0 lb");
  });
});

describe("stopLabel", () => {
  it("names a break", () => {
    const stop = {
      kind: "break",
      starts_at: "2026-12-04T13:00:00-06:00",
      ends_at: "2026-12-04T13:30:00-06:00",
    } as const;
    expect(stopLabel(stop)).toBe("Break");
  });

  it("names an off-duty period as a rest in hours", () => {
    const stop = {
      kind: "off_duty",
      starts_at: "2026-12-04T21:00:00-06:00",
      ends_at: "2026-12-05T07:00:00-06:00",
    } as const;
    expect(stopLabel(stop)).toBe("10 h rest");
  });
});

describe("escalationReason", () => {
  const risk = { level: "severe", wind: "severe", rain: "low", snow: "low" } as const;

  it("names the wind and the load when a load rule raised the level", () => {
    expect(
      escalationReason({
        checkpoint: { weather: { wind_mph: 38.4 }, risk: { ...risk, load_escalated: true } },
        loadLb: 42000,
      }),
    ).toBe("38.4 mph wind with a 42,000 lb load");
  });

  it("has no reason when the weather alone set the level", () => {
    expect(
      escalationReason({
        checkpoint: { weather: { wind_mph: 48 }, risk: { ...risk, load_escalated: false } },
        loadLb: 42000,
      }),
    ).toBeNull();
  });
});
