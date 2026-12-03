import "maplibre-gl/dist/maplibre-gl.css";

import { Box } from "@mui/material";
import {
  AttributionControl,
  Map,
  NavigationControl,
  useMap,
  type MapRef,
} from "@vis.gl/react-maplibre";
import { setWorkerUrl, type Map as MapLibreMap } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useMemo, useState } from "react";

import type { PlanResponse } from "../api/types";
import { boundsOf, decodePolyline6, type Bounds } from "../lib/geometry";
import { color } from "../theme";
import { CheckpointPopup } from "./CheckpointPopup";
import { Forecast } from "./Forecast";
import type { MapRoute } from "./layers";
import { PlanLayers } from "./PlanLayers";

// MapLibre builds its worker path at runtime, which Vite cannot see, so hand it the emitted file.
setWorkerUrl(workerUrl);

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
const CONTINENTAL_US: Bounds = [
  [-124.8, 24.4],
  [-66.9, 49.4],
];

// OpenFreeMap's dark style asks for a "circle-11" icon that its sprite lacks. A blank image stands in.
function fillMissingIcons(ref: MapRef | null) {
  const map = ref?.getMap();
  map?.setMissingStyleImageResolver((id) => {
    if (!map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
  });
}

// The heatmap sits under the base map's place labels, which are the style's last layers.
function firstLabelLayer(map: MapLibreMap): string | undefined {
  const layers = map.getStyle().layers;
  return layers[layers.findLastIndex((layer) => layer.type !== "symbol") + 1]?.id;
}

function FitToRoutes({ routes }: { routes: MapRoute[] }) {
  const map = useMap().current;
  useEffect(() => {
    if (map === undefined) return;
    const container = map.getContainer();
    const side = Math.round(Math.min(64, container.clientWidth * 0.08));
    const scrubber = container.querySelector<HTMLElement>("[data-scrubber]");
    const scrubberTop = scrubber === null ? 0 : container.clientHeight - scrubber.offsetTop;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.fitBounds(boundsOf(routes.flatMap((route) => route.coordinates)), {
      padding: { top: side, right: side + 40, left: side, bottom: scrubberTop + side / 2 },
      duration: reduceMotion ? 0 : 900,
    });
  }, [map, routes]);
  return null;
}

export function RouteMap({
  view,
  loadLb,
  onSelect,
}: {
  view: { plan: PlanResponse; planKey: number; selectedId: string } | null;
  loadLb: number;
  onSelect: (routeId: string) => void;
}) {
  const [style, setStyle] = useState<{ labelLayer: string | undefined } | null>(null);
  const plan = view?.plan;
  const routes = useMemo(
    () =>
      plan?.routes.map((route) => ({ ...route, coordinates: decodePolyline6(route.polyline6) })) ??
      [],
    [plan],
  );

  return (
    <Box sx={{ position: "relative", height: "100%", background: color.canvas }}>
      <Map
        ref={fillMissingIcons}
        id="main"
        initialViewState={{ bounds: CONTINENTAL_US, fitBoundsOptions: { padding: 24 } }}
        mapStyle={STYLE_URL}
        dragRotate={false}
        pitchWithRotate={false}
        touchPitch={false}
        attributionControl={false}
        onLoad={(event) => setStyle({ labelLayer: firstLabelLayer(event.target) })}
        style={{ position: "absolute", inset: 0 }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        <AttributionControl position="bottom-right" compact={false} />
        {style !== null && view !== null && (
          <>
            <PlanLayers routes={routes} selectedId={view.selectedId} onSelect={onSelect} />
            <Forecast
              key={view.planKey}
              plan={view.plan}
              routes={routes}
              selectedId={view.selectedId}
              beforeId={style.labelLayer}
            />
            <CheckpointPopup routes={routes} loadLb={loadLb} onSelect={onSelect} />
            <FitToRoutes routes={routes} />
          </>
        )}
      </Map>
    </Box>
  );
}
