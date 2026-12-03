import type { Checkpoint, Stop } from "../api/types";

const wholeNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const tenths = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const hundredths = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMiles(miles: number): string {
  return `${wholeNumber.format(miles)} mi`;
}

export function formatMile(mile: number): string {
  return `Mile ${wholeNumber.format(mile)}`;
}

export function formatWeight(pounds: number): string {
  return `${wholeNumber.format(pounds)} lb`;
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} m`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} m`;
}

// Weather rounds down so a value just under a risk band edge never shows as the edge itself.
// The epsilon keeps 0.29 from flooring to 0.28 through binary floating point.
function floorTo(value: number, step: number): number {
  return Math.floor(value / step + 1e-9) * step;
}

export function formatWind(mph: number): string {
  return `${tenths.format(floorTo(mph, 0.1))} mph`;
}

const thousandths = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

// No Travel starts just above these rates, so the rate itself is still Severe. A value over
// one must never display as the rate, or the reading and the No Travel pill disagree.
const NO_TRAVEL_ABOVE = { rain: 1, snow: 3 } as const;

export function formatRate({
  inchesPerHour,
  kind,
}: {
  inchesPerHour: number;
  kind: keyof typeof NO_TRAVEL_ABOVE;
}): string {
  const shown = floorTo(inchesPerHour, 0.01);
  const edge = NO_TRAVEL_ABOVE[kind];
  if (Math.abs(shown - edge) < 1e-9 && inchesPerHour > edge) {
    return `${thousandths.format(Math.max(floorTo(inchesPerHour, 0.001), edge + 0.001))} in/hr`;
  }
  return `${hundredths.format(shown)} in/hr`;
}

export function stopLabel(stop: Pick<Stop, "kind" | "starts_at" | "ends_at">): string {
  switch (stop.kind) {
    case "break":
      return "Break";
    case "off_duty":
      return `${formatDuration((Date.parse(stop.ends_at) - Date.parse(stop.starts_at)) / 1000)} rest`;
    default: {
      const unknownKind: never = stop.kind;
      return unknownKind;
    }
  }
}

export function escalationReason({
  checkpoint,
  loadLb,
}: {
  checkpoint: { weather: Pick<Checkpoint["weather"], "wind_mph">; risk: Checkpoint["risk"] };
  loadLb: number;
}): string | null {
  if (!checkpoint.risk.load_escalated) return null;
  return `${formatWind(checkpoint.weather.wind_mph)} wind with a ${formatWeight(loadLb)} load`;
}
