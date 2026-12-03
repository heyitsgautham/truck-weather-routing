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

function RouteCountNote({
  count,
  complete,
  onRetry,
}: {
  count: number;
  complete: boolean;
  onRetry: () => void;
}) {
  const found =
    count === 1 ? "1 truck route for this trip." : `${count} distinct truck routes for this trip.`;
  if (complete) {
    return (
      <Box component="p" sx={{ m: 0, fontSize: 12, lineHeight: "17px", color: color.textFaint }}>
        {found}
      </Box>
    );
  }
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) auto",
        alignItems: "center",
        gap: "12px",
        p: "10px 10px 10px 14px",
        borderRadius: "12px",
        border: `1px solid ${color.line}`,
        fontSize: 12,
        lineHeight: "17px",
        color: color.textMuted,
      }}
    >
      <Box component="p" sx={{ m: 0, textWrap: "pretty" }}>
        {found} Couldn't check for more routes, because the routing service didn't answer.
      </Box>
      <Button
        size="small"
        variant="outlined"
        onClick={onRetry}
        sx={{
          px: "12px",
          borderColor: color.lineStrong,
          color: color.text,
          fontWeight: 600,
          "&:hover": { borderColor: color.ice, background: color.raisedHover },
        }}
      >
        Try again
      </Button>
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
  onRetry,
  onHighlight,
}: {
  planned: Planned;
  selected: Route;
  loadLb: number;
  onSelect: (routeId: string) => void;
  onRetry: () => void;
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
      {(routes.length < 3 || !planned.plan.routes_complete) && (
        <RouteCountNote
          count={routes.length}
          complete={planned.plan.routes_complete}
          onRetry={onRetry}
        />
      )}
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
