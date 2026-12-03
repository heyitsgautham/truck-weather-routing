import { Box } from "@mui/material";

import type { Checkpoint } from "../api/types";
import { formatRate, formatWind } from "../lib/format";
import { RISK } from "../lib/risk";
import { color, numeric } from "../theme";

export function WeatherReadout({
  checkpoint,
}: {
  checkpoint: Pick<Checkpoint, "weather" | "risk">;
}) {
  const { weather, risk } = checkpoint;
  const factors = [
    { name: "Wind", value: formatWind(weather.wind_mph), level: risk.wind },
    {
      name: "Rain",
      value: formatRate({ inchesPerHour: weather.rain_in_per_hr, kind: "rain" }),
      level: risk.rain,
    },
    {
      name: "Snow",
      value: formatRate({ inchesPerHour: weather.snow_in_per_hr, kind: "snow" }),
      level: risk.snow,
    },
  ];
  return (
    <Box
      component="span"
      sx={{ display: "flex", flexWrap: "wrap", columnGap: "14px", rowGap: "2px", fontSize: 12 }}
    >
      {factors.map(({ name, value, level }) => (
        <Box component="span" key={name} sx={{ whiteSpace: "nowrap", color: color.textFaint }}>
          {name}{" "}
          <Box
            component="span"
            sx={{
              ...numeric,
              color: level !== "low" && level === risk.level ? RISK[level].color : color.textMuted,
            }}
          >
            {value}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
