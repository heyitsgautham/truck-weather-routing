import { Box } from "@mui/material";
import { Popup, useMap } from "@vis.gl/react-maplibre";
import type { MapMouseEvent } from "maplibre-gl";
import { useEffect, useState } from "react";

import { escalationReason, formatMile } from "../lib/format";
import { checkpointFromFeatureId, type CheckpointRef } from "../lib/geometry";
import { RISK } from "../lib/risk";
import { formatClockWithZone } from "../lib/time";
import { color, numeric } from "../theme";
import { RiskPill } from "../ui/RiskPill";
import { WeatherReadout } from "../ui/WeatherReadout";
import { CHECKPOINT_LAYERS, CHECKPOINT_SOURCE, ROUTE_LAYERS, type MapRoute } from "./layers";

// Hovering a checkpoint dot, or tapping it on a touch screen, shows its forecast. Clicking a
// route line selects that route.
export function CheckpointPopup({
  routes,
  loadLb,
  onSelect,
}: {
  routes: MapRoute[];
  loadLb: number;
  onSelect: (routeId: string) => void;
}) {
  const map = useMap().current?.getMap();
  const [shown, setShown] = useState<CheckpointRef | null>(null);

  useEffect(() => {
    if (map === undefined) return undefined;
    let hovered: number | undefined;
    const show = (id: number | undefined) => {
      if (id === hovered) return;
      if (hovered !== undefined) {
        map.setFeatureState({ source: CHECKPOINT_SOURCE, id: hovered }, { hover: false });
      }
      hovered = id;
      if (id !== undefined) map.setFeatureState({ source: CHECKPOINT_SOURCE, id }, { hover: true });
      map.getCanvas().style.cursor = id === undefined ? "" : "pointer";
      setShown(checkpointFromFeatureId(id));
    };
    const featureAt = (event: MapMouseEvent, layers: string[]) =>
      map.queryRenderedFeatures(event.point, { layers })[0];

    const onMove = (event: MapMouseEvent) => {
      const id = featureAt(event, CHECKPOINT_LAYERS)?.id;
      show(typeof id === "number" ? id : undefined);
      if (id === undefined) {
        map.getCanvas().style.cursor =
          featureAt(event, ROUTE_LAYERS) === undefined ? "" : "pointer";
      }
    };
    const onClick = (event: MapMouseEvent) => {
      const id = featureAt(event, CHECKPOINT_LAYERS)?.id;
      show(typeof id === "number" ? id : undefined);
      const route: unknown = featureAt(event, ROUTE_LAYERS)?.properties.route;
      if (id === undefined && typeof route === "string") onSelect(route);
    };
    const onLeave = () => show(undefined);

    map.on("mousemove", onMove);
    map.on("click", onClick);
    map.getCanvas().addEventListener("mouseleave", onLeave);
    return () => {
      show(undefined);
      map.off("mousemove", onMove);
      map.off("click", onClick);
      map.getCanvas().removeEventListener("mouseleave", onLeave);
    };
  }, [map, onSelect]);

  const route = shown === null ? undefined : routes[shown.routeIndex];
  const checkpoint = shown === null ? undefined : route?.checkpoints[shown.checkpointIndex];
  if (route === undefined || checkpoint === undefined) return null;
  const reason = escalationReason({ checkpoint, loadLb });

  return (
    <Popup
      longitude={checkpoint.lon}
      latitude={checkpoint.lat}
      offset={14}
      closeButton={false}
      closeOnClick={false}
      maxWidth="280px"
    >
      <Box sx={{ display: "grid", gap: "6px", minWidth: 200 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <Box component="span" sx={{ fontSize: 12, color: color.textMuted }}>
            Route {route.id}
          </Box>
          <RiskPill level={checkpoint.risk.level} />
        </Box>
        <Box sx={{ ...numeric, fontSize: 13, color: color.text }}>
          {formatMile(checkpoint.mile)} · {formatClockWithZone(new Date(checkpoint.eta))}
        </Box>
        <WeatherReadout checkpoint={checkpoint} />
        {reason !== null && (
          <Box sx={{ fontSize: 12, color: RISK[checkpoint.risk.level].color }}>{reason}</Box>
        )}
      </Box>
    </Popup>
  );
}
