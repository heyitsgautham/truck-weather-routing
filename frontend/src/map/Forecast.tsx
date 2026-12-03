import LocalShippingRounded from "@mui/icons-material/LocalShippingRounded";
import { Box } from "@mui/material";
import { Layer, Marker, Source } from "@vis.gl/react-maplibre";
import type { HeatmapLayerSpecification } from "maplibre-gl";
import { memo, useEffect, useMemo, useState } from "react";

import type { PlanResponse, RiskLevel } from "../api/types";
import { positionAt } from "../lib/geometry";
import {
  HEATMAP_INTENSITY,
  heatmapColor,
  heatmapGeoJson,
  heatmapRadius,
  heatmapWeight,
} from "../lib/heatmap";
import { RISK_LEVELS } from "../lib/risk";
import { color } from "../theme";
import type { MapRoute } from "./layers";
import { FORECAST_HOURS, Scrubber } from "./Scrubber";

const STEP_MS = 400;
const ON_TOP = { zIndex: 3 };

// Calm stays faint so the map reads through it, and each level above it gets louder,
// so a storm shows as clear red over the corridor instead of blending into maroon.
const HEATMAP_OPACITY: Record<RiskLevel, number> = {
  low: 0.22,
  moderate: 0.6,
  high: 0.7,
  severe: 0.8,
  no_travel: 0.85,
};

const TruckBadge = memo(function TruckBadge({ id, selected }: { id: string; selected: boolean }) {
  return (
    <Box
      role="img"
      aria-label={`Route ${id} truck`}
      sx={{
        display: "grid",
        placeItems: "center",
        width: 24,
        height: 24,
        borderRadius: "50%",
        background: selected ? color.routeSelected : color.panel,
        border: `1.5px solid ${selected ? color.canvas : color.routeAlternate}`,
        color: selected ? color.iceInk : color.text,
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.6)",
      }}
    >
      <LocalShippingRounded sx={{ fontSize: 14 }} />
    </Box>
  );
});

function Truck({ route, hour, selected }: { route: MapRoute; hour: number; selected: boolean }) {
  const at = positionAt({ positions: route.positions_by_hour, hour });
  if (at === null) return null;
  return (
    <Marker longitude={at[0]} latitude={at[1]} style={selected ? ON_TOP : undefined}>
      <TruckBadge id={route.id} selected={selected} />
    </Marker>
  );
}

// Owns the forecast hour. Moving it re-renders only this subtree: one weight per heatmap layer,
// the truck markers and the scrubber. The heatmap source keeps the same data for the whole plan.
export function Forecast({
  plan,
  routes,
  selectedId,
  beforeId,
}: {
  plan: PlanResponse;
  routes: MapRoute[];
  selectedId: string;
  beforeId: string | undefined;
}) {
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const heat = useMemo(() => heatmapGeoJson(plan.heatmap), [plan.heatmap]);
  const heatLayers = useMemo(
    () =>
      RISK_LEVELS.map((level) => ({
        level,
        paint: {
          "heatmap-radius": heatmapRadius,
          "heatmap-intensity": HEATMAP_INTENSITY,
          "heatmap-color": heatmapColor(level),
          "heatmap-opacity": HEATMAP_OPACITY[level],
          "heatmap-weight": heatmapWeight({ level, hour }),
        } satisfies HeatmapLayerSpecification["paint"],
      })),
    [hour],
  );

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => {
      const next = hour + 1;
      setHour(next);
      if (next >= FORECAST_HOURS) setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, hour]);

  return (
    <>
      {/* Each layer goes in just under the labels as it mounts, so No Travel ends up on top. */}
      {/* One tile holds the whole grid. With deeper tiles, a node's kernel vanishes whenever its
          tile is off screen, and zoomed in between nodes that leaves no heatmap at all. */}
      <Source id="heatmap" type="geojson" data={heat} maxzoom={0}>
        {heatLayers.map(({ level, paint }) => (
          <Layer
            key={level}
            id={`heatmap-${level}`}
            type="heatmap"
            beforeId={beforeId}
            paint={paint}
          />
        ))}
      </Source>
      {routes.map((route) => (
        <Truck key={route.id} route={route} hour={hour} selected={route.id === selectedId} />
      ))}
      <Scrubber
        departure={plan.departure_at}
        routes={routes}
        selectedId={selectedId}
        hour={hour}
        playing={playing}
        onHour={(next) => {
          setPlaying(false);
          setHour(next);
        }}
        onPlay={() => {
          if (hour >= FORECAST_HOURS) setHour(0);
          setPlaying(!playing);
        }}
      />
    </>
  );
}
