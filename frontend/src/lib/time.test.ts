import { describe, expect, it } from "vitest";

import {
  dayTicks,
  forecastAt,
  formatClock,
  formatClockWithZone,
  fromLocalInputValue,
  hoursBetween,
  nextQuarterHour,
  toIsoWithOffset,
  toLocalInputValue,
  zoneName,
} from "./time";

// vitest.config pins TZ to America/Chicago, so local times below are Central.

describe("nextQuarterHour", () => {
  it("rounds up to the next 15 minute mark", () => {
    const rounded = nextQuarterHour(new Date("2026-12-03T18:41:10-06:00"));
    expect(rounded.toISOString()).toBe(new Date("2026-12-03T18:45:00-06:00").toISOString());
  });

  it("keeps a time already on the mark", () => {
    const rounded = nextQuarterHour(new Date("2026-12-03T18:45:00-06:00"));
    expect(rounded.toISOString()).toBe(new Date("2026-12-03T18:45:00-06:00").toISOString());
  });

  it("moves a millisecond past the mark to the next one", () => {
    const rounded = nextQuarterHour(new Date("2026-12-03T18:45:00.001-06:00"));
    expect(rounded.toISOString()).toBe(new Date("2026-12-03T19:00:00-06:00").toISOString());
  });
});

describe("datetime-local values", () => {
  it("writes the local wall clock time", () => {
    expect(toLocalInputValue(new Date("2026-12-03T18:45:00-06:00"))).toBe("2026-12-03T18:45");
  });

  it("reads the local wall clock time", () => {
    expect(fromLocalInputValue("2026-12-03T18:45")?.toISOString()).toBe("2026-12-04T00:45:00.000Z");
  });

  it("rejects an empty or partial value", () => {
    expect(fromLocalInputValue("")).toBeNull();
    expect(fromLocalInputValue("2026-12-03")).toBeNull();
  });
});

describe("toIsoWithOffset", () => {
  it("writes the local offset in winter and summer", () => {
    expect(toIsoWithOffset(new Date("2026-12-04T00:45:00Z"))).toBe("2026-12-03T18:45:00-06:00");
    expect(toIsoWithOffset(new Date("2026-07-01T14:00:00Z"))).toBe("2026-07-01T09:00:00-05:00");
  });
});

describe("clock formatting", () => {
  it("shows weekday and time", () => {
    expect(formatClock(new Date("2026-12-04T15:32:00Z"))).toBe("Fri 9:32 AM");
  });

  it("names the short zone", () => {
    expect(zoneName(new Date("2026-12-04T15:32:00Z"))).toBe("CST");
    expect(zoneName(new Date("2026-07-01T15:32:00Z"))).toBe("CDT");
    expect(formatClockWithZone(new Date("2026-12-04T15:32:00Z"))).toBe("Fri 9:32 AM CST");
  });
});

describe("forecast timeline", () => {
  const departure = new Date("2026-12-03T18:45:00-06:00");

  it("measures fractional hours between two times", () => {
    expect(hoursBetween({ from: departure, to: new Date("2026-12-04T20:15:00-06:00") })).toBe(25.5);
  });

  it("labels an hour offset with its clock time", () => {
    expect(forecastAt({ departure, hour: 0 })).toEqual({
      offset: "+0 h",
      clock: "Thu 6:45 PM CST",
    });
    expect(forecastAt({ departure, hour: 12 })).toEqual({
      offset: "+12 h",
      clock: "Fri 6:45 AM CST",
    });
  });

  it("puts a tick at each local midnight inside the window", () => {
    expect(dayTicks({ departure, hours: 48 })).toEqual([
      { hour: 5.25, label: "FRI 4" },
      { hour: 29.25, label: "SAT 5" },
    ]);
  });

  it("places midnights correctly across a daylight saving change", () => {
    const beforeFallBack = new Date("2026-10-31T12:00:00-05:00");
    expect(dayTicks({ departure: beforeFallBack, hours: 48 })).toEqual([
      { hour: 12, label: "SUN 1" },
      { hour: 37, label: "MON 2" },
    ]);
  });
});
