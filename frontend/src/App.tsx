import { Box } from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { planTrip } from "./api/client";
import type { PlanResponse, Route } from "./api/types";
import type { CheckpointRef } from "./lib/geometry";
import type { PlanOutcome } from "./lib/planOutcome";
import { RouteMap } from "./map/RouteMap";
import { useCheckpointHighlight } from "./map/useCheckpointHighlight";
import { PlanProblem, PlanResult, RouteSkeletons, type Planned } from "./panel/Results";
import { TripForm } from "./panel/TripForm";
import { color } from "./theme";

function Brand() {
  return (
    <Box component="header" sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <Box component="img" src="/favicon.svg" alt="" sx={{ width: 22, height: 24 }} />
      <Box>
        <Box
          component="h1"
          sx={{ m: 0, fontSize: 17, fontWeight: 800, lineHeight: "20px", letterSpacing: "0.01em" }}
        >
          Rigcast
        </Box>
        <Box component="p" sx={{ m: 0, fontSize: 12, lineHeight: "16px", color: color.textFaint }}>
          Weather-aware truck routing
        </Box>
      </Box>
    </Box>
  );
}

type RoutePick = { plan: PlanResponse; routeId: string };

// A pick belongs to the plan it was made on, so a new plan falls back to its recommendation.
function selectedRoute(planned: Planned, pick: RoutePick | null): Route {
  if (pick?.plan !== planned.plan) return planned.recommended;
  return planned.plan.routes.find((route) => route.id === pick.routeId) ?? planned.recommended;
}

function Outcome({
  outcome,
  pick,
  loadLb,
  onSelect,
  onHighlight,
  onRetry,
}: {
  outcome: PlanOutcome;
  pick: RoutePick | null;
  loadLb: number;
  onSelect: (routeId: string) => void;
  onHighlight: (checkpoint: CheckpointRef | null) => void;
  onRetry: () => void;
}) {
  switch (outcome.kind) {
    case "planned":
      return (
        <PlanResult
          planned={outcome}
          selected={selectedRoute(outcome, pick)}
          loadLb={loadLb}
          onSelect={onSelect}
          onHighlight={onHighlight}
          onRetry={onRetry}
        />
      );
    case "failed":
      return <PlanProblem detail={outcome.detail} onRetry={onRetry} />;
    case "unroutable":
      return <PlanProblem detail={outcome.detail} onRetry={null} />;
    case "invalid":
      return outcome.general.length === 0 ? null : (
        <PlanProblem detail={outcome.general.join(" ")} onRetry={null} />
      );
    default: {
      const unknownKind: never = outcome;
      return unknownKind;
    }
  }
}

export function App() {
  const planning = useMutation({ mutationFn: planTrip });
  const outcome = planning.data;
  const planned = outcome?.kind === "planned" ? outcome : null;
  const plan = planned?.plan ?? null;
  const [pick, setPick] = useState<RoutePick | null>(null);
  const select = useCallback(
    (routeId: string) => {
      if (plan !== null) setPick({ plan, routeId });
    },
    [plan],
  );
  const highlight = useCheckpointHighlight();
  const loadLb = planning.variables?.load_weight_lb ?? 0;
  const retry = () => {
    if (planning.variables !== undefined) planning.mutate(planning.variables);
  };

  return (
    <Box
      sx={{
        display: "grid",
        height: "100dvh",
        gridTemplateAreas: { xs: '"map" "panel"', md: '"panel map"' },
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "400px minmax(0, 1fr)" },
        gridTemplateRows: { xs: "50dvh minmax(0, 1fr)", md: "minmax(0, 1fr)" },
      }}
    >
      <Box
        component="aside"
        sx={{
          gridArea: "panel",
          overflowY: "auto",
          background: color.panel,
          borderRight: { md: `1px solid ${color.line}` },
          borderTop: { xs: `1px solid ${color.line}`, md: "none" },
        }}
      >
        <Box
          sx={{ display: "grid", gap: "24px", p: { xs: "20px 16px 32px", md: "24px 24px 40px" } }}
        >
          <Brand />
          <TripForm
            onPlan={planning.mutate}
            pending={planning.isPending}
            serverErrors={outcome?.kind === "invalid" ? outcome.fields : {}}
            showExamples={planning.isIdle}
            planKey={planned === null ? null : planning.submittedAt}
          />
          {planning.isPending ? (
            <RouteSkeletons />
          ) : (
            outcome !== undefined && (
              <Outcome
                key={planning.submittedAt}
                outcome={outcome}
                pick={pick}
                loadLb={loadLb}
                onSelect={select}
                onHighlight={highlight}
                onRetry={retry}
              />
            )
          )}
        </Box>
      </Box>
      <Box component="main" sx={{ gridArea: "map", minHeight: 0 }}>
        <RouteMap
          view={
            planned === null
              ? null
              : {
                  plan: planned.plan,
                  planKey: planning.submittedAt,
                  selectedId: selectedRoute(planned, pick).id,
                }
          }
          loadLb={loadLb}
          onSelect={select}
        />
      </Box>
    </Box>
  );
}
