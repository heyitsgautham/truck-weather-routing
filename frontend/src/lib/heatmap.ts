import type { FeatureCollection, Point } from "geojson";
import type { ExpressionSpecification } from "maplibre-gl";

import type { Heatmap, RiskLevel } from "../api/types";
import { RISK, RISK_LEVELS } from "./risk";

// The map draws one heatmap layer per risk level, so a field's edge fades to transparent in its
// own colour. A single density ramp would fade a No Travel edge through red, orange and green.

// Each node's kernel is a Gaussian with sigma at this fraction of the grid spacing.
// At 0.6 neighbouring kernels overlap enough that a uniform field has under 1% ripple,
// and the corridor edge still falls off within one cell.
const SIGMA_PER_SPACING = 0.6;

// MapLibre sums weight * intensity * N(0, sigma) peaks, so a dense uniform grid of weight 1
// sums to intensity * sqrt(2 pi) * (sigma / spacing)^2. This intensity makes that sum 1.
export const HEATMAP_INTENSITY = 1 / (Math.sqrt(2 * Math.PI) * SIGMA_PER_SPACING ** 2);

// MapLibre's world is 512 px wide at zoom 0.
const PIXELS_PER_DEGREE_AT_ZOOM_0 = 512 / 360;

export type HeatProperties = { r: number; [hour: `h${number}`]: number };

// Mercator stretches latitude by 1 / cos(lat), so a square grid in degrees is taller than wide on
// screen. Sizing each kernel to the geometric mean of the two spacings keeps the sum level at any latitude.
function kernelRadiusAtZoom0({ lat, spacing }: { lat: number; spacing: number }): number {
  const spacingPx =
    (spacing * PIXELS_PER_DEGREE_AT_ZOOM_0) / Math.sqrt(Math.cos((lat * Math.PI) / 180));
  // MapLibre's heatmap-radius is three sigma.
  return 3 * SIGMA_PER_SPACING * spacingPx;
}

export function heatmapGeoJson(heatmap: Heatmap): FeatureCollection<Point, HeatProperties> {
  return {
    type: "FeatureCollection",
    features: heatmap.nodes.map(({ lat, lon, levels }) => {
      const properties: HeatProperties = {
        r: kernelRadiusAtZoom0({ lat, spacing: heatmap.spacing_deg }),
      };
      for (const [hour, level] of levels.entries()) properties[`h${hour}`] = level;
      return { type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties };
    }),
  };
}

export function heatmapWeight({
  level,
  hour,
}: {
  level: RiskLevel;
  hour: number;
}): ExpressionSpecification {
  return ["match", ["get", `h${hour}`], RISK_LEVELS.indexOf(level), 1, 0];
}

// Base 2 doubles the radius per zoom level, as the grid spacing on screen does.
export const heatmapRadius: ExpressionSpecification = [
  "interpolate",
  ["exponential", 2],
  ["zoom"],
  0,
  ["get", "r"],
  24,
  ["*", ["get", "r"], 2 ** 24],
];

export function heatmapColor(level: RiskLevel): ExpressionSpecification {
  const { color } = RISK[level];
  return ["interpolate", ["linear"], ["heatmap-density"], 0, `${color}00`, 1, color];
}
