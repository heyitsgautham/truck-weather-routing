import type { Checkpoint, Stop } from "../api/types";

export type TimelineEntry<C, S> =
  | { kind: "checkpoint"; item: C; index: number; at: number }
  | { kind: "stop"; item: S; at: number };

// In time order. A checkpoint reached as a stop begins is listed before the stop.
export function routeTimeline<
  C extends Pick<Checkpoint, "mile" | "eta">,
  S extends Pick<Stop, "mile" | "starts_at">,
>({ checkpoints, stops }: { checkpoints: C[]; stops: S[] }): TimelineEntry<C, S>[] {
  const entries: TimelineEntry<C, S>[] = [
    ...checkpoints.map((item, index) => ({
      kind: "checkpoint" as const,
      item,
      index,
      at: Date.parse(item.eta),
    })),
    ...stops.map((item) => ({ kind: "stop" as const, item, at: Date.parse(item.starts_at) })),
  ];
  const order = (entry: TimelineEntry<C, S>) => (entry.kind === "checkpoint" ? 0 : 1);
  return entries.toSorted((a, b) => a.at - b.at || order(a) - order(b));
}
