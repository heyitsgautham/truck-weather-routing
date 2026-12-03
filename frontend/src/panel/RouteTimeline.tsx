import { Box } from "@mui/material";
import { styled } from "@mui/material/styles";
import { memo, useMemo } from "react";

import type { Checkpoint, Route, Stop } from "../api/types";
import { escalationReason, formatMile, stopLabel } from "../lib/format";
import type { CheckpointRef } from "../lib/geometry";
import { RISK } from "../lib/risk";
import { formatClock, zoneName } from "../lib/time";
import { routeTimeline } from "../lib/timeline";
import { color, numeric } from "../theme";
import { RiskPill } from "../ui/RiskPill";
import { WeatherReadout } from "../ui/WeatherReadout";

const RAIL = 20;

const Row = styled("li")({
  position: "relative",
  display: "grid",
  gap: "4px",
  padding: `8px 8px 8px ${RAIL + 8}px`,
  borderRadius: 8,
  "&:hover": { background: color.raised },
  "&::before": {
    content: '""',
    position: "absolute",
    left: RAIL / 2 - 1,
    top: 0,
    bottom: 0,
    width: 2,
    background: color.line,
  },
  "&:first-of-type::before": { top: 18 },
  "&:last-of-type::before": { bottom: "auto", height: 18 },
});

const Marker = styled("span")({
  position: "absolute",
  left: RAIL / 2 - 5,
  top: 13,
  width: 10,
  height: 10,
  borderRadius: "50%",
  boxShadow: `0 0 0 3px ${color.panel}`,
});

const Line = styled("span")({
  display: "grid",
  gridTemplateColumns: "88px minmax(0, 1fr) auto",
  alignItems: "center",
  columnGap: "8px",
  minHeight: 20,
  fontSize: 13,
});

const Num = styled("span")({ ...numeric, color: color.text });

function CheckpointRow({
  checkpoint,
  loadLb,
  onHover,
}: {
  checkpoint: Checkpoint;
  loadLb: number;
  onHover: (hovering: boolean) => void;
}) {
  const reason = escalationReason({ checkpoint, loadLb });
  const level = RISK[checkpoint.risk.level];
  return (
    <Row
      data-testid="checkpoint-row"
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <Marker style={{ background: level.color }} />
      <Line>
        <Num sx={{ fontWeight: 600 }}>{formatMile(checkpoint.mile)}</Num>
        <Num sx={{ color: color.textMuted }}>{formatClock(new Date(checkpoint.eta))}</Num>
        <RiskPill level={checkpoint.risk.level} />
      </Line>
      <WeatherReadout checkpoint={checkpoint} />
      {reason !== null && (
        <Box component="span" sx={{ fontSize: 12, color: level.color }}>
          {reason}
        </Box>
      )}
    </Row>
  );
}

function StopRow({ stop }: { stop: Stop }) {
  return (
    <Row data-testid="stop-row">
      <Marker
        style={{ borderRadius: 2, background: color.panel, border: `2px solid ${color.textMuted}` }}
      />
      <Box component="span" sx={{ fontSize: 13, fontWeight: 600 }}>
        {stopLabel(stop)} at <Num>{formatMile(stop.mile).toLowerCase()}</Num>
      </Box>
      <Box component="span" sx={{ fontSize: 12, color: color.textMuted }}>
        <Num>{formatClock(new Date(stop.starts_at))}</Num> to{" "}
        <Num>{formatClock(new Date(stop.ends_at))}</Num>
      </Box>
    </Row>
  );
}

export const RouteTimeline = memo(function RouteTimeline({
  route,
  routeIndex,
  loadLb,
  onHighlight,
}: {
  route: Route;
  routeIndex: number;
  loadLb: number;
  onHighlight: (checkpoint: CheckpointRef | null) => void;
}) {
  const entries = useMemo(() => routeTimeline(route), [route]);
  return (
    <Box
      component="section"
      aria-labelledby="timeline-heading"
      sx={{ display: "grid", gap: "8px" }}
    >
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <Box
          component="h2"
          id="timeline-heading"
          sx={{ m: 0, fontSize: 14, fontWeight: 700, letterSpacing: "0.01em" }}
        >
          Route {route.id} checkpoints
        </Box>
        <Box component="span" sx={{ fontSize: 12, color: color.textFaint }}>
          Times in {zoneName(new Date(route.arrival_at))}
        </Box>
      </Box>
      <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {entries.map((entry) =>
          entry.kind === "checkpoint" ? (
            <CheckpointRow
              key={`c${entry.index}`}
              checkpoint={entry.item}
              loadLb={loadLb}
              onHover={(hovering) =>
                onHighlight(hovering ? { routeIndex, checkpointIndex: entry.index } : null)
              }
            />
          ) : (
            <StopRow key={`s${entry.item.starts_at}`} stop={entry.item} />
          ),
        )}
      </Box>
    </Box>
  );
});
