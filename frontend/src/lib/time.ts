// Every time shows in the viewer's own zone, the one the browser reports.

const QUARTER_HOUR_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const clock = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  hour: "numeric",
  minute: "2-digit",
});
const zone = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" });
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" });

export function nextQuarterHour(now: Date): Date {
  return new Date(Math.ceil(now.getTime() / QUARTER_HOUR_MS) * QUARTER_HOUR_MS);
}

const pad = (value: number) => String(value).padStart(2, "0");

export function toLocalInputValue(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// A date-time string without an offset parses as local time.
export function fromLocalInputValue(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toIsoWithOffset(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const offset = `${sign}${pad(Math.floor(Math.abs(offsetMinutes) / 60))}:${pad(Math.abs(offsetMinutes) % 60)}`;
  return `${toLocalInputValue(date)}:${pad(date.getSeconds())}${offset}`;
}

export function formatClock(date: Date): string {
  return clock.format(date);
}

export function zoneName(date: Date): string {
  return zone.formatToParts(date).find((part) => part.type === "timeZoneName")?.value ?? "";
}

export function formatClockWithZone(date: Date): string {
  return `${formatClock(date)} ${zoneName(date)}`;
}

export function hoursBetween({ from, to }: { from: Date; to: Date }): number {
  return (to.getTime() - from.getTime()) / HOUR_MS;
}

export function forecastAt({ departure, hour }: { departure: Date; hour: number }): {
  offset: string;
  clock: string;
} {
  return {
    offset: `+${hour} h`,
    clock: formatClockWithZone(new Date(departure.getTime() + hour * HOUR_MS)),
  };
}

export function dayTicks({
  departure,
  hours,
}: {
  departure: Date;
  hours: number;
}): { hour: number; label: string }[] {
  const ticks: { hour: number; label: string }[] = [];
  const midnight = new Date(departure);
  midnight.setHours(24, 0, 0, 0);
  while (hoursBetween({ from: departure, to: midnight }) <= hours) {
    ticks.push({
      hour: hoursBetween({ from: departure, to: midnight }),
      label: `${weekday.format(midnight).toUpperCase()} ${midnight.getDate()}`,
    });
    midnight.setDate(midnight.getDate() + 1);
  }
  return ticks;
}
