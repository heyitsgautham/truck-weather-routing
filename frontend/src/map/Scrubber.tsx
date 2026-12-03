import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";
import { Box, IconButton, Slider } from "@mui/material";
import { memo, useMemo } from "react";

import type { Route } from "../api/types";
import { RISK, RISK_LEVELS } from "../lib/risk";
import { dayTicks, forecastAt, hoursBetween } from "../lib/time";
import { color, numeric } from "../theme";
import { Shield } from "../ui/Shield";

export const FORECAST_HOURS = 48;
const HOURS = Array.from({ length: FORECAST_HOURS + 1 }, (_, hour) => hour);
const at = (hour: number) => `${(hour / FORECAST_HOURS) * 100}%`;

const Legend = memo(function Legend() {
  return (
    <Box
      component="ul"
      aria-label="Risk levels"
      sx={{ display: "flex", gap: { xs: "9px", sm: "12px" }, m: 0, p: 0, listStyle: "none" }}
    >
      {RISK_LEVELS.map((level) => (
        <Box
          component="li"
          key={level}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "5px",
            fontSize: 11,
            lineHeight: "14px",
            color: color.textMuted,
            whiteSpace: "nowrap",
          }}
        >
          <Box
            component="span"
            sx={{ width: 8, height: 8, borderRadius: "2px", background: RISK[level].color }}
          />
          {RISK[level].label}
        </Box>
      ))}
    </Box>
  );
});

// Changes with the plan and the selected route, never with the hour.
const Timeline = memo(function Timeline({
  start,
  routes,
  selectedId,
}: {
  start: Date;
  routes: Pick<Route, "id" | "arrival_at">[];
  selectedId: string;
}) {
  const days = useMemo(() => dayTicks({ departure: start, hours: FORECAST_HOURS }), [start]);
  const arrivals = routes
    .map((route) => ({
      id: route.id,
      hour: hoursBetween({ from: start, to: new Date(route.arrival_at) }),
    }))
    .filter((arrival) => arrival.hour <= FORECAST_HOURS)
    .toSorted((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));
  return (
    <>
      <Box component="svg" aria-hidden width="100%" height={8} sx={{ display: "block" }}>
        {HOURS.map((tick) => (
          <line
            key={tick}
            x1={at(tick)}
            x2={at(tick)}
            y1={tick % 6 === 0 ? 0 : 4}
            y2={8}
            stroke={tick % 6 === 0 ? color.textFaint : color.lineStrong}
          />
        ))}
      </Box>
      {arrivals.map((arrival) => {
        const selected = arrival.id === selectedId;
        return (
          <Box
            key={arrival.id}
            aria-hidden
            sx={{
              position: "absolute",
              top: { xs: -4, sm: -18 },
              left: at(arrival.hour),
              display: "grid",
              justifyItems: "center",
              transform: "translateX(-50%)",
              pointerEvents: "none",
            }}
          >
            <Box sx={{ display: { xs: "none", sm: "block" }, height: 14 }}>
              {selected && <Shield label={arrival.id} tone="selected" size={13} />}
            </Box>
            <Box
              sx={{
                width: 2,
                height: { xs: 16, sm: 18 },
                borderRadius: 1,
                background: selected ? color.routeSelected : color.routeAlternate,
              }}
            />
          </Box>
        );
      })}
      {days.map((day) => {
        const nearEnd = day.hour > FORECAST_HOURS * 0.9;
        return (
          <Box
            key={day.label}
            aria-hidden
            sx={{
              position: "absolute",
              bottom: 0,
              left: at(day.hour),
              transform: nearEnd ? "translateX(-100%)" : "none",
              px: "5px",
              borderLeft: nearEnd ? "none" : `1px solid ${color.textFaint}`,
              borderRight: nearEnd ? `1px solid ${color.textFaint}` : "none",
              ...numeric,
              fontSize: 11,
              lineHeight: "12px",
              letterSpacing: "0.06em",
              color: color.textMuted,
              whiteSpace: "nowrap",
            }}
          >
            {day.label}
          </Box>
        );
      })}
    </>
  );
});

export function Scrubber({
  departure,
  routes,
  selectedId,
  hour,
  playing,
  onHour,
  onPlay,
}: {
  departure: string;
  routes: Pick<Route, "id" | "arrival_at">[];
  selectedId: string;
  hour: number;
  playing: boolean;
  onHour: (hour: number) => void;
  onPlay: () => void;
}) {
  const start = useMemo(() => new Date(departure), [departure]);
  const now = forecastAt({ departure: start, hour });

  return (
    <Box
      data-scrubber
      sx={{
        position: "absolute",
        zIndex: 4,
        left: { xs: 8, sm: 16 },
        right: { xs: 8, sm: 16 },
        bottom: 24,
        display: "grid",
        gridTemplateColumns: "36px minmax(0, 1fr)",
        columnGap: { xs: "10px", sm: "16px" },
        alignItems: "center",
        p: { xs: "8px 12px 6px 10px", sm: "12px 20px 10px 14px" },
        borderRadius: "12px",
        background: color.panel,
        border: `1px solid ${color.line}`,
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
      }}
    >
      <IconButton
        aria-label={playing ? "Pause forecast" : "Play forecast"}
        onClick={onPlay}
        sx={{
          gridRow: "1 / span 2",
          width: 36,
          height: 36,
          background: color.ice,
          color: color.iceInk,
          "&:hover": { background: color.iceBright },
        }}
      >
        {playing ? <PauseRounded /> : <PlayArrowRounded />}
      </IconButton>

      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: { xs: "4px 16px", sm: "6px 16px" },
        }}
      >
        <Box
          data-testid="forecast-label"
          sx={{ ...numeric, fontSize: 13, lineHeight: "18px", color: color.text }}
        >
          <Box component="span" sx={{ color: color.ice, fontWeight: 600 }}>
            {now.offset}
          </Box>
          <Box component="span" sx={{ color: color.textFaint, wordSpacing: "normal" }}>
            {" · "}
          </Box>
          {now.clock}
        </Box>
        <Legend />
      </Box>

      <Box sx={{ position: "relative", mt: { xs: "8px", sm: "18px" }, pb: "14px" }}>
        <Timeline start={start} routes={routes} selectedId={selectedId} />
        <Slider
          aria-label="Forecast hour"
          min={0}
          max={FORECAST_HOURS}
          step={1}
          value={hour}
          onChange={(_, value) => typeof value === "number" && onHour(value)}
          getAriaValueText={(value) => {
            const label = forecastAt({ departure: start, hour: value });
            return `${label.offset}, ${label.clock}`;
          }}
          sx={{
            display: "block",
            py: "6px",
            "@media (pointer: coarse)": { py: "12px", my: "-6px" },
          }}
        />
      </Box>
    </Box>
  );
}
