import polyline from "@mapbox/polyline";
import type { FeatureCollection, LineString, Point } from "geojson";

import type { Checkpoint, RiskLevel, Route } from "../api/types";

export type LngLat = [lon: number, lat: number];
export type Bounds = [southWest: LngLat, northEast: LngLat];
export type CheckpointRef = { routeIndex: number; checkpointIndex: number };

export function decodePolyline6(encoded: string): LngLat[] {
  return polyline.decode(encoded, 6).map(([lat, lon]) => [lon, lat]);
}

// A route never has this many checkpoints, so one number can carry both indexes. MapLibre's
// feature state needs a numeric id.
const CHECKPOINTS_PER_ROUTE = 10_000;

export function checkpointFeatureId({ routeIndex, checkpointIndex }: CheckpointRef): number {
  return routeIndex * CHECKPOINTS_PER_ROUTE + checkpointIndex;
}

export function checkpointFromFeatureId(id: string | number | undefined): CheckpointRef | null {
  if (typeof id !== "number") return null;
  return {
    routeIndex: Math.floor(id / CHECKPOINTS_PER_ROUTE),
    checkpointIndex: id % CHECKPOINTS_PER_ROUTE,
  };
}

export function boundsOf(coordinates: LngLat[]): Bounds {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lon, lat] of coordinates) {
    west = Math.min(west, lon);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    north = Math.max(north, lat);
  }
  return [
    [west, south],
    [east, north],
  ];
}

// Flat-earth distance is accurate enough to place a label along a route.
function distance([lon1, lat1]: LngLat, [lon2, lat2]: LngLat): number {
  const cosLat = Math.cos(((lat1 + lat2) * Math.PI) / 360);
  return Math.hypot((lon2 - lon1) * cosLat, lat2 - lat1);
}

export function pointAlong({
  coordinates,
  fraction,
}: {
  coordinates: LngLat[];
  fraction: number;
}): LngLat | undefined {
  const [first, ...rest] = coordinates;
  if (first === undefined) return undefined;
  const legs: { from: LngLat; to: LngLat; length: number }[] = [];
  let end = first;
  for (const to of rest) {
    legs.push({ from: end, to, length: distance(end, to) });
    end = to;
  }
  let remaining = fraction * legs.reduce((sum, leg) => sum + leg.length, 0);
  for (const { from, to, length } of legs) {
    if (remaining <= length && length > 0) {
      const t = remaining / length;
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    }
    remaining -= length;
  }
  return end;
}

// Fractions along a route to try for its callout, nearest the middle first.
const CALLOUT_FRACTIONS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74];

// Alternates often share their middle miles. Each callout takes the candidate nearest its route's
// middle that sits at least a tenth of the plan's extent from the callouts already placed.
export function calloutPoints(lines: LngLat[][]): (LngLat | undefined)[] {
  const [southWest, northEast] = boundsOf(lines.flat());
  const minGap = 0.1 * distance(southWest, northEast);
  const placed: LngLat[] = [];
  return lines.map((coordinates) => {
    let best: LngLat | undefined;
    let bestGap = -1;
    for (const fraction of CALLOUT_FRACTIONS) {
      const point = pointAlong({ coordinates, fraction });
      if (point === undefined) continue;
      const gap = Math.min(Infinity, ...placed.map((other) => distance(point, other)));
      if (gap > bestGap) [best, bestGap] = [point, gap];
      if (gap >= minGap) break;
    }
    if (best !== undefined) placed.push(best);
    return best;
  });
}

// The contract sends each hour as a [lat, lon] array.
export function positionAt({
  positions,
  hour,
}: {
  positions: number[][];
  hour: number;
}): LngLat | null {
  const [lat, lon] = positions[hour] ?? [];
  return lat === undefined || lon === undefined ? null : [lon, lat];
}

export function routeLinesGeoJson(
  routes: (Pick<Route, "id"> & { coordinates: LngLat[] })[],
): FeatureCollection<LineString, { route: string }> {
  return {
    type: "FeatureCollection",
    features: routes.map(({ id, coordinates }) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates },
      properties: { route: id },
    })),
  };
}

export function checkpointsGeoJson(
  routes: (Pick<Route, "id"> & {
    checkpoints: readonly (Pick<Checkpoint, "lat" | "lon"> & { risk: { level: RiskLevel } })[];
  })[],
): FeatureCollection<Point, { route: string; level: RiskLevel }> {
  return {
    type: "FeatureCollection",
    features: routes.flatMap(({ id, checkpoints }, routeIndex) =>
      checkpoints.map(({ lat, lon, risk }, checkpointIndex) => ({
        type: "Feature" as const,
        id: checkpointFeatureId({ routeIndex, checkpointIndex }),
        geometry: { type: "Point" as const, coordinates: [lon, lat] },
        properties: { route: id, level: risk.level },
      })),
    ),
  };
}
