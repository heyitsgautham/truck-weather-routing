import { Box } from "@mui/material";

import { color } from "../theme";

// The interstate shield outline, also used by public/favicon.svg.
const SHIELD_PATH =
  "M12 3.2C10 1.4 6.5.8 3 1.6c-.8.2-1.5.9-1.5 1.8V9c0 8 4.5 13 10.5 16 6-3 10.5-8 10.5-16V3.4c0-.9-.7-1.6-1.5-1.8-3.5-.8-7-.2-9 1.6Z";

type Tone = "selected" | "plain";

const fills: Record<Tone, { fill: string; stroke: string; ink: string }> = {
  selected: { fill: color.routeSelected, stroke: color.routeSelected, ink: color.iceInk },
  plain: { fill: color.raised, stroke: color.routeAlternate, ink: color.text },
};

export function Shield({ label, tone, size = 24 }: { label: string; tone: Tone; size?: number }) {
  const { fill, stroke, ink } = fills[tone];
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        position: "relative",
        display: "inline-grid",
        flex: "none",
        placeItems: "center",
        width: size,
        height: (size * 26) / 24,
        color: ink,
        fontSize: size * 0.5,
        fontWeight: 800,
        lineHeight: 1,
      }}
    >
      <svg viewBox="0 0 24 26" width="100%" height="100%" style={{ position: "absolute" }}>
        <path d={SHIELD_PATH} fill={fill} stroke={stroke} strokeWidth={1.5} />
      </svg>
      <Box component="span" sx={{ position: "relative", mt: "-12%" }}>
        {label}
      </Box>
    </Box>
  );
}
