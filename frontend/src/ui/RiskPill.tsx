import { Box } from "@mui/material";
import { alpha } from "@mui/material/styles";

import type { RiskLevel } from "../api/types";
import { RISK } from "../lib/risk";

export function RiskPill({ level }: { level: RiskLevel }) {
  const { label, color } = RISK[level];
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        flex: "none",
        alignItems: "center",
        gap: "6px",
        height: 20,
        px: "8px",
        borderRadius: 10,
        background: alpha(color, 0.14),
        color,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.03em",
        whiteSpace: "nowrap",
        "&::before": {
          content: '""',
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: color,
        },
      }}
    >
      {label}
    </Box>
  );
}
