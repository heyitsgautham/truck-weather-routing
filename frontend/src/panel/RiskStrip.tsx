import { Box } from "@mui/material";
import { useId, useMemo, useState, type PointerEvent } from "react";

import type { Route } from "../api/types";
import { riskProfile, riskRuns, segmentAtMile, type ProfileSegment } from "../lib/profile";
import { RISK } from "../lib/risk";
import { color } from "../theme";

const BAR_HEIGHT = 8;
const NOTCH_HEIGHT = 4;

export function RiskStrip({
  route,
  onHover,
}: {
  route: Pick<Route, "distance_mi" | "checkpoints" | "stops">;
  onHover: (checkpointIndex: number | null) => void;
}) {
  const clipId = useId();
  const segments = useMemo(() => riskProfile(route), [route]);
  const runs = useMemo(() => riskRuns(segments), [segments]);
  const [hovered, setHovered] = useState<ProfileSegment | null>(null);
  const at = (mile: number) => `${(mile / route.distance_mi) * 100}%`;

  const hover = (segment: ProfileSegment | null) => {
    if (segment === hovered) return;
    setHovered(segment);
    onHover(segment?.checkpointIndex ?? null);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const mile = ((event.clientX - box.left) / box.width) * route.distance_mi;
    hover(segmentAtMile({ segments, mile }) ?? null);
  };

  return (
    <Box
      component="svg"
      aria-hidden
      width="100%"
      height={BAR_HEIGHT + NOTCH_HEIGHT + 1}
      onPointerMove={onPointerMove}
      onPointerLeave={() => hover(null)}
      sx={{ display: "block", overflow: "visible" }}
    >
      <clipPath id={clipId}>
        <rect width="100%" height={BAR_HEIGHT} rx={2} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <rect width="100%" height={BAR_HEIGHT} fill={color.line} />
        {runs.map((run) => (
          <rect
            key={run.startMile}
            x={at(run.startMile)}
            width={at(run.endMile - run.startMile)}
            height={BAR_HEIGHT}
            fill={RISK[run.level].color}
          />
        ))}
        {hovered !== null && (
          <rect
            x={at(hovered.startMile)}
            width={at(hovered.endMile - hovered.startMile)}
            height={BAR_HEIGHT}
            fill={color.routeSelected}
            opacity={0.45}
          />
        )}
      </g>
      {route.stops.map((stop) => (
        <g key={stop.starts_at}>
          <line
            x1={at(stop.mile)}
            x2={at(stop.mile)}
            y2={BAR_HEIGHT}
            stroke={color.raised}
            strokeWidth={2}
          />
          <line
            x1={at(stop.mile)}
            x2={at(stop.mile)}
            y1={BAR_HEIGHT + 1}
            y2={BAR_HEIGHT + 1 + NOTCH_HEIGHT}
            stroke={color.textFaint}
            strokeWidth={1.5}
          />
        </g>
      ))}
    </Box>
  );
}
