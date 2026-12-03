import { describe, expect, it } from "vitest";

import type { Heatmap, RiskLevel } from "../api/types";
import {
  HEATMAP_INTENSITY,
  heatmapColor,
  heatmapGeoJson,
  heatmapRadius,
  heatmapWeight,
} from "./heatmap";
import { RISK, RISK_LEVELS } from "./risk";

// MapLibre's heatmap kernel, from its heatmap.fragment.glsl.
const GAUSS_COEF = 0.3989422804014327;
const OUTSIDE_CORRIDOR = -1;

function projectToPixels({ lon, lat, zoom }: { lon: number; lat: number; zoom: number }) {
  const world = 512 * 2 ** zoom;
  const y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return { x: ((lon + 180) / 360) * world, y: ((1 - y / Math.PI) / 2) * world };
}

function grid({ lat, levelAt }: { lat: number; levelAt: (col: number) => number }) {
  const spacing = 0.25;
  const nodes: Heatmap["nodes"] = [];
  for (let row = -7; row <= 7; row++) {
    for (let col = -7; col <= 7; col++) {
      const level = levelAt(col);
      if (level === OUTSIDE_CORRIDOR) continue;
      nodes.push({
        lat: lat + row * spacing,
        lon: -95 + col * spacing,
        levels: Array.from({ length: 49 }, () => level),
      });
    }
  }
  return heatmapGeoJson({ spacing_deg: spacing, nodes }).features;
}

function densityAt({
  features,
  level,
  lon,
  lat,
  zoom,
}: {
  features: ReturnType<typeof grid>;
  level: RiskLevel;
  lon: number;
  lat: number;
  zoom: number;
}) {
  const here = projectToPixels({ lon, lat, zoom });
  let density = 0;
  for (const { geometry, properties } of features) {
    const [nodeLon, nodeLat] = geometry.coordinates;
    if (nodeLon === undefined || nodeLat === undefined) throw new Error("node without a position");
    const node = projectToPixels({ lon: nodeLon, lat: nodeLat, zoom });
    // An exponential base 2 interpolation from (0, r) to (24, r * 2^24) is exactly r * 2^zoom.
    const radius = properties.r * 2 ** zoom;
    const distance = Math.hypot(here.x - node.x, here.y - node.y) / radius;
    // The layer's match expression, checked by shape below, evaluated for hour 0.
    const weight = properties.h0 === RISK_LEVELS.indexOf(level) ? 1 : 0;
    density += weight * HEATMAP_INTENSITY * GAUSS_COEF * Math.exp(-0.5 * 3 * 3 * distance ** 2);
  }
  return density;
}

describe("heatmapGeoJson", () => {
  it("flattens each hour's level index into its own numeric property", () => {
    const [feature] = heatmapGeoJson({
      spacing_deg: 0.25,
      nodes: [{ lat: 40, lon: -95, levels: [0, 4, ...Array.from({ length: 47 }, () => 2)] }],
    }).features;
    expect(feature?.geometry.coordinates).toEqual([-95, 40]);
    expect(feature?.properties.h0).toBe(0);
    expect(feature?.properties.h1).toBe(4);
    expect(feature?.properties.h48).toBe(2);
  });
});

describe("heatmap paint", () => {
  it("weighs a node 1 in a level's layer only when the hour's level is that level", () => {
    expect(heatmapWeight({ level: "low", hour: 0 })).toEqual(["match", ["get", "h0"], 0, 1, 0]);
    expect(heatmapWeight({ level: "no_travel", hour: 48 })).toEqual([
      "match",
      ["get", "h48"],
      4,
      1,
      0,
    ]);
  });

  it("scales the kernel radius with zoom at base 2, so it tracks the grid spacing", () => {
    expect(heatmapRadius).toEqual([
      "interpolate",
      ["exponential", 2],
      ["zoom"],
      0,
      ["get", "r"],
      24,
      ["*", ["get", "r"], 2 ** 24],
    ]);
  });

  it("fades each layer from transparent to its own colour, with no other colour on the ramp", () => {
    for (const level of RISK_LEVELS) {
      const { color } = RISK[level];
      expect(heatmapColor(level)).toEqual([
        "interpolate",
        ["linear"],
        ["heatmap-density"],
        0,
        `${color}00`,
        1,
        color,
      ]);
    }
  });
});

describe("heatmap calibration", () => {
  for (const lat of [32, 47]) {
    for (const zoom of [4, 6, 8]) {
      it(`fills a uniform field's own layer to full colour at latitude ${lat}, zoom ${zoom}`, () => {
        for (const [index, level] of RISK_LEVELS.entries()) {
          const features = grid({ lat, levelAt: () => index });
          const onNode = densityAt({ features, level, lon: -95, lat, zoom });
          const betweenNodes = densityAt({ features, level, lon: -94.875, lat: lat + 0.125, zoom });
          expect(Math.abs(onNode - 1)).toBeLessThan(0.03);
          expect(Math.abs(betweenNodes - 1)).toBeLessThan(0.03);
        }
      });
    }
  }

  it("fades a field's edge to transparent without any lower level's layer appearing", () => {
    const features = grid({ lat: 40, levelAt: (col) => (col <= 0 ? 4 : OUTSIDE_CORRIDOR) });
    const across = [-95.5, -95, -94.75, -94.5, -94.25].map((lon) =>
      densityAt({ features, level: "no_travel", lon, lat: 40, zoom: 6 }),
    );
    expect(across).toEqual(across.toSorted((a, b) => b - a));
    expect(across.at(-1)).toBeLessThan(0.05);
    for (const level of RISK_LEVELS.slice(0, 4)) {
      for (const lon of [-95.5, -95, -94.75, -94.5, -94.25]) {
        expect(densityAt({ features, level, lon, lat: 40, zoom: 6 })).toBe(0);
      }
    }
  });
});
