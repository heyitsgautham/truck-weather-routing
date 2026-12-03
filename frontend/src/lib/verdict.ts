import type { DecidingFactor, Route } from "../api/types";
import { formatDuration } from "./format";
import { RISK } from "./risk";

export type RouteRisk = Pick<Route, "id" | "miles_by_level" | "average_risk" | "total_s">;

export type Verdict = { tone: "safe" | "unsafe"; headline: string; detail: string };

// The contract has no "safe" flag. A plan is unsafe when even its best route crosses No Travel weather.
export function verdict({
  recommended,
  runnerUp,
  factor,
}: {
  recommended: RouteRisk;
  runnerUp: RouteRisk | null;
  factor: DecidingFactor;
}): Verdict {
  const noTravel = recommended.miles_by_level.no_travel;
  if (noTravel > 0) {
    return {
      tone: "unsafe",
      headline: "No route is safe at this departure time",
      detail:
        runnerUp === null
          ? `Route ${recommended.id} crosses ${noTravel} mi of No Travel weather. Try a later departure.`
          : `Route ${recommended.id} ranks first. ${decidingSentence({ best: recommended, runnerUp, factor })} Try a later departure.`,
    };
  }
  return {
    tone: "safe",
    headline: `Route ${recommended.id} recommended`,
    detail:
      runnerUp === null
        ? "It is the only truck route in this plan."
        : decidingSentence({ best: recommended, runnerUp, factor }),
  };
}

function decidingSentence({
  best,
  runnerUp,
  factor,
}: {
  best: RouteRisk;
  runnerUp: RouteRisk;
  factor: DecidingFactor;
}): string {
  const against = `on Route ${runnerUp.id}.`;
  switch (factor) {
    case "no_travel_miles":
      return `Fewest ${RISK.no_travel.label} miles: ${best.miles_by_level.no_travel} vs ${runnerUp.miles_by_level.no_travel} ${against}`;
    case "severe_miles":
      return `Fewest ${RISK.severe.label} miles: ${best.miles_by_level.severe} vs ${runnerUp.miles_by_level.severe} ${against}`;
    case "high_miles":
      return `Fewest ${RISK.high.label} miles: ${best.miles_by_level.high} vs ${runnerUp.miles_by_level.high} ${against}`;
    case "average_risk":
      return `Lowest average risk: ${best.average_risk.toFixed(1)} vs ${runnerUp.average_risk.toFixed(1)} ${against}`;
    case "travel_time": {
      const [bestTime, runnerUpTime] = [
        formatDuration(best.total_s),
        formatDuration(runnerUp.total_s),
      ];
      // The server ranks time to the second, so a win can be smaller than the minutes shown.
      return bestTime === runnerUpTime
        ? `Same risk, and under a minute faster than Route ${runnerUp.id}.`
        : `Shortest total time: ${bestTime} vs ${runnerUpTime} ${against}`;
    }
    case "tie":
      return `Route ${runnerUp.id} ties it on every measure, so the first listed wins.`;
    case "only_route":
      return "It is the only truck route in this plan.";
    default: {
      const unknownFactor: never = factor;
      return unknownFactor;
    }
  }
}
