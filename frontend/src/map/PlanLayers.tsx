import { Box, ButtonBase } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { Layer, Marker, Source } from "@vis.gl/react-maplibre";
import type { ExpressionSpecification, FilterSpecification } from "maplibre-gl";
import { memo, useMemo } from "react";

import type { Route } from "../api/types";
import { formatDuration, stopLabel } from "../lib/format";
import { calloutPoints, checkpointsGeoJson, routeLinesGeoJson, type LngLat } from "../lib/geometry";
import { riskColorMatch } from "../lib/risk";
import { color, numeric } from "../theme";
import { Shield } from "../ui/Shield";
import { CHECKPOINT_SOURCE, type MapRoute } from "./layers";

const hovered: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
const ON_TOP = { zIndex: 2 };

function Endpoint({ at, kind }: { at: LngLat; kind: "origin" | "destination" }) {
  return (
    <Marker longitude={at[0]} latitude={at[1]} style={ON_TOP}>
      <Box
        role="img"
        aria-label={kind === "origin" ? "Origin" : "Destination"}
        sx={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          background: kind === "origin" ? color.canvas : color.routeSelected,
          border: `3px solid ${kind === "origin" ? color.routeSelected : color.canvas}`,
          boxShadow: `0 0 0 2px ${color.routeSelected}, 0 2px 8px rgba(0, 0, 0, 0.6)`,
        }}
      />
    </Marker>
  );
}

function StopMarker({ stop }: { stop: Route["stops"][number] }) {
  return (
    <Marker longitude={stop.lon} latitude={stop.lat} anchor="bottom" offset={[0, 4]}>
      <Box sx={{ display: "grid", justifyItems: "center", pointerEvents: "none" }}>
        <Box
          sx={{
            display: { xs: "none", sm: "block" },
            px: "6px",
            height: 20,
            lineHeight: "20px",
            borderRadius: "6px",
            background: color.panel,
            border: `1px solid ${color.lineStrong}`,
            color: color.text,
            fontSize: 11,
            fontWeight: 600,
            whiteSpace: "nowrap",
          }}
        >
          {stopLabel(stop)}
        </Box>
        <Box
          sx={{
            display: { xs: "none", sm: "block" },
            width: "1px",
            height: 6,
            background: color.lineStrong,
          }}
        />
        <Box
          sx={{
            width: 8,
            height: 8,
            borderRadius: "2px",
            background: color.panel,
            border: `2px solid ${color.routeSelected}`,
          }}
        />
      </Box>
    </Marker>
  );
}

function Callout({
  route,
  at,
  selected,
  onSelect,
}: {
  route: MapRoute;
  at: LngLat;
  selected: boolean;
  onSelect: (routeId: string) => void;
}) {
  return (
    <Marker longitude={at[0]} latitude={at[1]} style={selected ? ON_TOP : undefined}>
      <ButtonBase
        aria-label={`Select route ${route.id}, ${formatDuration(route.total_s)}`}
        onClick={() => onSelect(route.id)}
        sx={{
          gap: "6px",
          height: 28,
          pl: "4px",
          pr: { xs: "4px", sm: "9px" },
          borderRadius: "8px",
          background: selected ? color.routeSelected : alpha(color.panel, 0.94),
          border: `1px solid ${selected ? color.routeSelected : color.routeAlternate}`,
          color: selected ? color.iceInk : color.text,
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.5)",
          fontSize: 12,
          fontWeight: 600,
          "&:hover": { borderColor: selected ? color.routeSelected : color.ice },
          "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${color.canvas}, 0 0 0 4px ${color.ice}` },
        }}
      >
        <Shield label={route.id} tone={selected ? "plain" : "selected"} size={18} />
        <Box component="span" sx={{ ...numeric, display: { xs: "none", sm: "inline" } }}>
          {formatDuration(route.total_s)}
        </Box>
      </ButtonBase>
    </Marker>
  );
}

export const PlanLayers = memo(function PlanLayers({
  routes,
  selectedId,
  onSelect,
}: {
  routes: MapRoute[];
  selectedId: string;
  onSelect: (routeId: string) => void;
}) {
  const lines = useMemo(() => routeLinesGeoJson(routes), [routes]);
  const checkpoints = useMemo(() => checkpointsGeoJson(routes), [routes]);
  const callouts = useMemo(() => calloutPoints(routes.map((route) => route.coordinates)), [routes]);
  const selected = routes.find((route) => route.id === selectedId);
  const [start, end] = [routes[0]?.coordinates[0], routes[0]?.coordinates.at(-1)];
  const isSelected: FilterSpecification = ["==", ["get", "route"], selectedId];
  const isAlternate: FilterSpecification = ["!=", ["get", "route"], selectedId];

  return (
    <>
      <Source id="routes" type="geojson" data={lines}>
        <Layer
          id="route-alternate"
          type="line"
          filter={isAlternate}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": color.routeAlternate,
            "line-width": ["interpolate", ["linear"], ["zoom"], 4, 3, 10, 6],
          }}
        />
        <Layer
          id="route-glow"
          type="line"
          filter={isSelected}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": color.ice,
            "line-width": ["interpolate", ["linear"], ["zoom"], 4, 12, 10, 22],
            "line-blur": 8,
            "line-opacity": 0.4,
          }}
        />
        <Layer
          id="route-core"
          type="line"
          filter={isSelected}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": color.routeSelected,
            "line-width": ["interpolate", ["linear"], ["zoom"], 4, 3.5, 10, 6],
          }}
        />
      </Source>
      <Source id={CHECKPOINT_SOURCE} type="geojson" data={checkpoints}>
        <Layer
          id="checkpoints-alternate"
          type="circle"
          filter={isAlternate}
          paint={{
            "circle-radius": ["case", hovered, 6, 3],
            "circle-color": riskColorMatch(["get", "level"]),
            "circle-stroke-color": color.canvas,
            "circle-stroke-width": 1,
          }}
        />
        <Layer
          id="checkpoints-selected"
          type="circle"
          filter={isSelected}
          paint={{
            "circle-radius": ["case", hovered, 8, 5],
            "circle-color": riskColorMatch(["get", "level"]),
            "circle-stroke-color": ["case", hovered, color.routeSelected, color.canvas],
            "circle-stroke-width": ["case", hovered, 2, 1.5],
          }}
        />
      </Source>
      {start !== undefined && <Endpoint at={start} kind="origin" />}
      {end !== undefined && <Endpoint at={end} kind="destination" />}
      {selected?.stops.map((stop) => (
        <StopMarker key={stop.starts_at} stop={stop} />
      ))}
      {routes.map((route, index) => {
        const at = callouts[index];
        return (
          at !== undefined && (
            <Callout
              key={route.id}
              route={route}
              at={at}
              selected={route.id === selectedId}
              onSelect={onSelect}
            />
          )
        );
      })}
    </>
  );
});
