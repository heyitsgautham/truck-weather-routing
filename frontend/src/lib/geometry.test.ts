import polyline from "@mapbox/polyline";
import { describe, expect, it } from "vitest";

import {
  boundsOf,
  calloutPoints,
  checkpointFeatureId,
  checkpointFromFeatureId,
  checkpointsGeoJson,
  decodePolyline6,
  pointAlong,
  positionAt,
  routeLinesGeoJson,
} from "./geometry";

describe("decodePolyline6", () => {
  it("decodes precision 6 into longitude, latitude pairs", () => {
    const encoded = polyline.encode(
      [
        [32.776665, -96.796989],
        [41.878113, -87.629799],
      ],
      6,
    );
    expect(decodePolyline6(encoded)).toEqual([
      [-96.796989, 32.776665],
      [-87.629799, 41.878113],
    ]);
  });
});

describe("checkpoint feature ids", () => {
  it("round-trips a route and checkpoint index through one numeric id", () => {
    const id = checkpointFeatureId({ routeIndex: 2, checkpointIndex: 137 });
    expect(checkpointFromFeatureId(id)).toEqual({ routeIndex: 2, checkpointIndex: 137 });
  });

  it("rejects ids that are not checkpoint ids", () => {
    expect(checkpointFromFeatureId(undefined)).toBeNull();
    expect(checkpointFromFeatureId("A")).toBeNull();
  });
});

describe("boundsOf", () => {
  it("wraps every coordinate", () => {
    expect(
      boundsOf([
        [-96.8, 32.8],
        [-87.6, 41.9],
        [-90, 30],
      ]),
    ).toEqual([
      [-96.8, 30],
      [-87.6, 41.9],
    ]);
  });
});

describe("pointAlong", () => {
  const line: [number, number][] = [
    [0, 0],
    [0, 1],
    [1, 1],
  ];

  it("walks the line by distance, not by vertex count", () => {
    const [lon, lat] = pointAlong({ coordinates: line, fraction: 0.5 }) ?? [];
    expect(lon).toBeCloseTo(0, 3);
    expect(lat).toBeCloseTo(1, 2);
  });

  it("returns the ends at 0 and 1", () => {
    expect(pointAlong({ coordinates: line, fraction: 0 })).toEqual([0, 0]);
    expect(pointAlong({ coordinates: line, fraction: 1 })).toEqual([1, 1]);
  });

  it("has no point on an empty line", () => {
    expect(pointAlong({ coordinates: [], fraction: 0.5 })).toBeUndefined();
  });
});

describe("positionAt", () => {
  const positions = [
    [32.8, -96.8],
    [33.5, -96.6],
  ];

  it("reads the truck's [lat, lon] at an hour as a map position", () => {
    expect(positionAt({ positions, hour: 1 })).toEqual([-96.6, 33.5]);
  });

  it("has no position past the end of the forecast", () => {
    expect(positionAt({ positions, hour: 2 })).toBeNull();
  });
});

const straight = (lat: number): [number, number][] => [
  [-100, lat],
  [-90, lat],
];

describe("calloutPoints", () => {
  it("labels a lone route at its midpoint", () => {
    expect(calloutPoints([straight(35)])).toEqual([[-95, 35]]);
  });

  it("keeps well separated routes at their midpoints", () => {
    expect(calloutPoints([straight(30), straight(40)])).toEqual([
      [-95, 30],
      [-95, 40],
    ]);
  });

  it("staggers routes that run close together so their callouts do not stack", () => {
    const points = calloutPoints([straight(35), straight(35.1), straight(35.2)]);
    const lons = points.map((point) => point?.[0]);
    expect(lons[0]).toBe(-95);
    expect(new Set(lons).size).toBe(3);
    for (const [index, point] of points.entries()) {
      for (const other of points.slice(index + 1)) {
        expect(Math.abs((point?.[0] ?? 0) - (other?.[0] ?? 0))).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe("map GeoJSON", () => {
  const routes = [
    {
      id: "A",
      coordinates: [
        [-96.8, 32.8],
        [-87.6, 41.9],
      ] satisfies [number, number][],
      checkpoints: [
        { lat: 32.8, lon: -96.8, risk: { level: "low" } },
        { lat: 41.9, lon: -87.6, risk: { level: "severe" } },
      ] as const,
    },
    {
      id: "B",
      coordinates: [
        [-96.8, 32.8],
        [-88, 41],
      ] satisfies [number, number][],
      checkpoints: [{ lat: 32.8, lon: -96.8, risk: { level: "high" } }] as const,
    },
  ];

  it("draws one line per route, tagged with its id", () => {
    const lines = routeLinesGeoJson(routes);
    expect(lines.features.map((feature) => feature.properties.route)).toEqual(["A", "B"]);
    expect(lines.features[0]?.geometry.coordinates).toEqual(routes[0]?.coordinates);
  });

  it("puts every route's checkpoints in one collection with ids the map can highlight", () => {
    const points = checkpointsGeoJson(routes);
    expect(
      points.features.map((feature) => [
        feature.id,
        feature.properties.route,
        feature.properties.level,
      ]),
    ).toEqual([
      [checkpointFeatureId({ routeIndex: 0, checkpointIndex: 0 }), "A", "low"],
      [checkpointFeatureId({ routeIndex: 0, checkpointIndex: 1 }), "A", "severe"],
      [checkpointFeatureId({ routeIndex: 1, checkpointIndex: 0 }), "B", "high"],
    ]);
    expect(points.features[1]?.geometry.coordinates).toEqual([-87.6, 41.9]);
  });
});
