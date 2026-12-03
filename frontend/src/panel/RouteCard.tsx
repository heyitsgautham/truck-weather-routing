import { Box, ButtonBase } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { memo } from "react";

import type { Route } from "../api/types";
import { formatDuration, formatMiles } from "../lib/format";
import type { CheckpointRef } from "../lib/geometry";
import { RISK } from "../lib/risk";
import { formatClockWithZone } from "../lib/time";
import { color, numeric } from "../theme";
import { Shield } from "../ui/Shield";
import { RiskStrip } from "./RiskStrip";

// Read by screen readers, not shown: the route letter lives in an aria-hidden shield.
const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

function Tally({ label, value, dot }: { label: string; value: string; dot?: string }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
      {dot !== undefined && (
        <Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", background: dot }} />
      )}
      <Box component="span" sx={{ color: color.textFaint }}>
        {label}
      </Box>
      <Box component="span" sx={{ ...numeric, color: color.text }}>
        {value}
      </Box>
    </Box>
  );
}

export const RouteCard = memo(function RouteCard({
  route,
  routeIndex,
  tag,
  selected,
  order,
  onSelect,
  onHighlight,
}: {
  route: Route;
  routeIndex: number;
  tag: string | null;
  selected: boolean;
  order: number;
  onSelect: (routeId: string) => void;
  onHighlight: (checkpoint: CheckpointRef | null) => void;
}) {
  const miles = route.miles_by_level;
  return (
    <ButtonBase
      data-testid={`route-card-${route.id}`}
      aria-pressed={selected}
      onClick={() => onSelect(route.id)}
      sx={{
        display: "grid",
        gap: "12px",
        width: "100%",
        p: "14px 16px 12px",
        textAlign: "left",
        borderRadius: "12px",
        border: `1px solid ${selected ? alpha(color.ice, 0.55) : color.line}`,
        background: selected ? alpha(color.ice, 0.06) : color.raised,
        transition: "border-color 150ms ease-out, background-color 150ms ease-out",
        animation: `rise 280ms cubic-bezier(0.2, 0.8, 0.2, 1) ${order * 60}ms backwards`,
        "&:hover": { borderColor: selected ? alpha(color.ice, 0.7) : color.lineStrong },
        "&.Mui-focusVisible": { boxShadow: `0 0 0 2px ${alpha(color.ice, 0.7)}` },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      <Box
        component="span"
        sx={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: "12px" }}
      >
        <Box component="span" sx={visuallyHidden}>
          Route {route.id},
        </Box>
        <Shield label={route.id} tone={selected ? "selected" : "plain"} size={30} />
        <Box component="span" sx={{ display: "grid", gap: "2px", minWidth: 0 }}>
          <Box
            component="span"
            sx={{ ...numeric, fontSize: 18, fontWeight: 600, lineHeight: "22px" }}
          >
            {formatMiles(route.distance_mi)}
          </Box>
          <Box component="span" sx={{ fontSize: 13, color: color.textMuted }}>
            Arrives{" "}
            <Box component="span" sx={{ ...numeric, color: color.text }}>
              {formatClockWithZone(new Date(route.arrival_at))}
            </Box>
          </Box>
        </Box>
        {tag !== null && (
          <Box
            component="span"
            sx={{
              alignSelf: "start",
              px: "8px",
              height: 22,
              lineHeight: "22px",
              borderRadius: "11px",
              border: `1px solid ${alpha(color.ice, 0.45)}`,
              color: color.ice,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.04em",
            }}
          >
            {tag}
          </Box>
        )}
      </Box>

      <Box component="span" sx={{ fontSize: 13, color: color.textMuted }}>
        <Box component="span" sx={{ ...numeric, color: color.text }}>
          {formatDuration(route.driving_s)}
        </Box>{" "}
        driving,{" "}
        {route.stops.length === 0 ? (
          "no rest stops needed"
        ) : (
          <>
            <Box component="span" sx={{ ...numeric, color: color.text }}>
              {formatDuration(route.total_s)}
            </Box>{" "}
            with rests
          </>
        )}
      </Box>

      <RiskStrip
        route={route}
        onHover={(checkpointIndex) =>
          onHighlight(checkpointIndex === null ? null : { routeIndex, checkpointIndex })
        }
      />

      <Box
        component="span"
        sx={{ display: "flex", flexWrap: "wrap", columnGap: "14px", rowGap: "4px", fontSize: 12 }}
      >
        {miles.no_travel > 0 && (
          <Tally
            label={RISK.no_travel.label}
            value={formatMiles(miles.no_travel)}
            dot={RISK.no_travel.color}
          />
        )}
        <Tally
          label={RISK.severe.label}
          value={formatMiles(miles.severe)}
          dot={RISK.severe.color}
        />
        <Tally label={RISK.high.label} value={formatMiles(miles.high)} dot={RISK.high.color} />
        <Tally label="Avg risk" value={route.average_risk.toFixed(1)} />
      </Box>
    </ButtonBase>
  );
});
