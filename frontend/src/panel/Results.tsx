import ErrorOutlineRounded from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import { Alert, Box, Button, Skeleton } from "@mui/material";
import { alpha } from "@mui/material/styles";

import type { Route } from "../api/types";
import type { CheckpointRef } from "../lib/geometry";
import type { PlanOutcome } from "../lib/planOutcome";
import { verdict, type Verdict } from "../lib/verdict";
import { color } from "../theme";
import { Shield } from "../ui/Shield";
import { RouteCard } from "./RouteCard";
import { RouteTimeline } from "./RouteTimeline";

export type Planned = Extract<PlanOutcome, { kind: "planned" }>;

function VerdictBanner({
  verdict: { tone, headline, detail },
  routeId,
}: {
  verdict: Verdict;
  routeId: string;
}) {
  const accent = tone === "safe" ? color.ice : color.danger;
  return (
    <Box
      role="status"
      sx={{
        display: "grid",
        gridTemplateColumns: "auto 1fr",
        gap: "12px",
        alignItems: "start",
        p: "12px 14px",
        borderRadius: "12px",
        background: alpha(accent, tone === "safe" ? 0.07 : 0.12),
        border: `1px solid ${alpha(accent, 0.35)}`,
        fontSize: 13,
        lineHeight: "19px",
        color: color.textMuted,
      }}
    >
      {tone === "safe" ? (
        <Shield label={routeId} tone="selected" size={22} />
      ) : (
        <WarningAmberRounded sx={{ color: color.danger, fontSize: 22 }} />
      )}
      <Box component="p" sx={{ m: 0, textWrap: "pretty" }}>
        <Box component="strong" sx={{ display: "block", color: color.text, fontSize: 14 }}>
          {headline}.
        </Box>
        {detail}
      </Box>
    </Box>
  );
}

function FewerRoutesNote({ count }: { count: number }) {
  return (
    <Box component="p" sx={{ m: 0, fontSize: 12, lineHeight: "17px", color: color.textFaint }}>
      {count === 1
        ? "Only one route. The router found no alternate truck route for this trip."
        : `Only ${count} routes. The router found no other truck route that differs enough from these.`}
    </Box>
  );
}

export function RouteSkeletons() {
  return (
    <Box aria-hidden sx={{ display: "grid", gap: "10px" }}>
      <Skeleton variant="rounded" height={64} sx={{ borderRadius: "12px" }} />
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} variant="rounded" height={148} sx={{ borderRadius: "12px" }} />
      ))}
    </Box>
  );
}

export function PlanResult({
  planned,
  selected,
  loadLb,
  onSelect,
  onHighlight,
}: {
  planned: Planned;
  selected: Route;
  loadLb: number;
  onSelect: (routeId: string) => void;
  onHighlight: (checkpoint: CheckpointRef | null) => void;
}) {
  const { routes } = planned.plan;
  const summary = verdict({
    recommended: planned.recommended,
    runnerUp: planned.runnerUp,
    factor: planned.plan.recommendation.deciding_factor,
  });
  // An unsafe plan's first route is the least bad, so its card must not read "Recommended".
  const tag = summary.tone === "safe" ? "Recommended" : "Ranks first";
  return (
    <Box sx={{ display: "grid", gap: "10px" }}>
      <VerdictBanner verdict={summary} routeId={planned.recommended.id} />
      {routes.map((route, index) => (
        <RouteCard
          key={route.id}
          route={route}
          routeIndex={index}
          order={index}
          tag={route === planned.recommended ? tag : null}
          selected={route === selected}
          onSelect={onSelect}
          onHighlight={onHighlight}
        />
      ))}
      {routes.length < 3 && <FewerRoutesNote count={routes.length} />}
      <Box sx={{ mt: "14px" }}>
        <RouteTimeline
          route={selected}
          routeIndex={routes.indexOf(selected)}
          loadLb={loadLb}
          onHighlight={onHighlight}
        />
      </Box>
    </Box>
  );
}

export function PlanProblem({ detail, onRetry }: { detail: string; onRetry: (() => void) | null }) {
  return (
    <Alert
      severity="error"
      icon={<ErrorOutlineRounded fontSize="inherit" />}
      action={
        onRetry !== null && (
          <Button color="inherit" size="small" onClick={onRetry} sx={{ fontWeight: 700 }}>
            Retry
          </Button>
        )
      }
    >
      {detail}
      {onRetry === null && (
        <Box component="span" sx={{ display: "block", mt: "4px", color: color.textMuted }}>
          Change the origin or destination above and plan again.
        </Box>
      )}
    </Alert>
  );
}
