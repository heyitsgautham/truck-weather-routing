import type { Checkpoint, Route } from "../api/types";

type RiskLevel = Checkpoint["risk"]["level"];

export type ProfileSegment = {
  startMile: number;
  endMile: number;
  level: RiskLevel;
  checkpointIndex: number;
};

export type RiskRun = Omit<ProfileSegment, "checkpointIndex">;

type ProfileRoute = Pick<Route, "distance_mi"> & {
  checkpoints: { mile: number; risk: { level: RiskLevel } }[];
};

// Each checkpoint covers half the gap to each neighbour, the same rule the server uses to total
// miles per level, so the strip's coloured lengths match the card's numbers.
export function riskProfile(route: ProfileRoute): ProfileSegment[] {
  const { checkpoints } = route;
  return checkpoints.map((checkpoint, index) => {
    const previous = checkpoints[index - 1];
    const next = checkpoints[index + 1];
    return {
      startMile: previous === undefined ? 0 : (previous.mile + checkpoint.mile) / 2,
      endMile: next === undefined ? route.distance_mi : (checkpoint.mile + next.mile) / 2,
      level: checkpoint.risk.level,
      checkpointIndex: index,
    };
  });
}

export function riskRuns(segments: ProfileSegment[]): RiskRun[] {
  const runs: RiskRun[] = [];
  for (const { startMile, endMile, level } of segments) {
    const last = runs.at(-1);
    if (last?.level === level) last.endMile = endMile;
    else runs.push({ startMile, endMile, level });
  }
  return runs;
}

export function segmentAtMile({
  segments,
  mile,
}: {
  segments: ProfileSegment[];
  mile: number;
}): ProfileSegment | undefined {
  return segments.find((segment) => mile < segment.endMile) ?? segments.at(-1);
}
