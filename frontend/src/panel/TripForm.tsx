import {
  Box,
  Button,
  FormHelperText,
  InputAdornment,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import type { PlanRequest } from "../api/types";
import type { FieldErrors } from "../lib/planOutcome";
import type { Place } from "../lib/places";
import { formatWeight } from "../lib/format";
import {
  formatClockWithZone,
  fromLocalInputValue,
  nextQuarterHour,
  toIsoWithOffset,
  toLocalInputValue,
  zoneName,
} from "../lib/time";
import { color, numeric } from "../theme";
import { PlaceField } from "./PlaceField";

type Interval = PlanRequest["sample_interval_mi"];
const INTERVALS: Interval[] = [10, 25, 50];

const EXAMPLE_LOAD = "40000";
const EXAMPLES: { origin: Place; destination: Place }[] = [
  {
    origin: { id: "example-dallas", name: "Dallas", region: "Texas", lat: 32.7767, lon: -96.797 },
    destination: {
      id: "example-chicago",
      name: "Chicago",
      region: "Illinois",
      lat: 41.8781,
      lon: -87.6298,
    },
  },
  {
    origin: {
      id: "example-denver",
      name: "Denver",
      region: "Colorado",
      lat: 39.7392,
      lon: -104.9903,
    },
    destination: {
      id: "example-salt-lake-city",
      name: "Salt Lake City",
      region: "Utah",
      lat: 40.7608,
      lon: -111.891,
    },
  },
  {
    origin: {
      id: "example-seattle",
      name: "Seattle",
      region: "Washington",
      lat: 47.6062,
      lon: -122.3321,
    },
    destination: {
      id: "example-boise",
      name: "Boise",
      region: "Idaho",
      lat: 43.615,
      lon: -116.2023,
    },
  },
];

type Draft = {
  origin: Place | null;
  destination: Place | null;
  departure: string;
  load: string;
  interval: Interval;
};

type Trip = {
  origin: Place;
  destination: Place;
  departure: Date;
  loadLb: number;
  interval: Interval;
};

// The server owns the range rules. The form only stops what cannot be sent at all.
function parseDraft(draft: Draft): { trip: Trip } | { errors: FieldErrors } {
  const { origin, destination, interval } = draft;
  const departure = fromLocalInputValue(draft.departure);
  const loadLb = /^\d+$/.test(draft.load.trim()) ? Number(draft.load) : null;
  if (origin !== null && destination !== null && departure !== null && loadLb !== null) {
    return { trip: { origin, destination, departure, loadLb, interval } };
  }
  const errors: FieldErrors = {};
  if (origin === null) errors.origin = "Choose an origin from the list.";
  if (destination === null) errors.destination = "Choose a destination from the list.";
  if (departure === null) errors.departure_at = "Enter a departure date and time.";
  if (loadLb === null) errors.load_weight_lb = "Enter the load in whole pounds.";
  return { errors };
}

function toRequest(trip: Trip): PlanRequest {
  return {
    origin: { lat: trip.origin.lat, lon: trip.origin.lon },
    destination: { lat: trip.destination.lat, lon: trip.destination.lon },
    departure_at: toIsoWithOffset(trip.departure),
    load_weight_lb: trip.loadLb,
    sample_interval_mi: trip.interval,
  };
}

function TripSummary({
  trip,
  open,
  formId,
  onToggle,
}: {
  trip: Trip;
  open: boolean;
  formId: string;
  onToggle: () => void;
}) {
  const section = useRef<HTMLElement>(null);
  // Folding the form can leave the panel scrolled past the summary, as it is after tapping an
  // example trip on a phone. Bring the summary, and the verdict under it, back into view.
  useEffect(() => {
    section.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <Box
      ref={section}
      component="section"
      aria-label="Trip"
      sx={{
        scrollMarginTop: 16,
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) auto",
        alignItems: "center",
        columnGap: "12px",
        p: "10px 10px 12px 14px",
        borderRadius: "12px",
        border: `1px solid ${color.line}`,
        background: color.raised,
      }}
    >
      <Box
        sx={{
          fontSize: 14,
          fontWeight: 700,
          lineHeight: "20px",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {trip.origin.name} to {trip.destination.name}
      </Box>
      <Button
        size="small"
        variant="outlined"
        aria-expanded={open}
        aria-controls={formId}
        onClick={onToggle}
        sx={{
          px: "12px",
          borderColor: color.lineStrong,
          color: color.text,
          fontWeight: 600,
          "&:hover": { borderColor: color.ice, background: color.raisedHover },
        }}
      >
        {open ? "Close" : "Edit trip"}
      </Button>
      <Box
        sx={{
          ...numeric,
          gridColumn: "1 / -1",
          mt: "2px",
          fontSize: 12,
          lineHeight: "18px",
          color: color.textMuted,
        }}
      >
        {formatClockWithZone(trip.departure)} · {formatWeight(trip.loadLb)} · every {trip.interval}{" "}
        mi
      </Box>
    </Box>
  );
}

// After a successful plan the form folds into a summary of the trip that was planned. planKey
// names that plan, so the next successful plan folds it again.
export function TripForm({
  onPlan,
  pending,
  serverErrors,
  showExamples,
  planKey,
}: {
  onPlan: (request: PlanRequest) => void;
  pending: boolean;
  serverErrors: FieldErrors;
  showExamples: boolean;
  planKey: number | null;
}) {
  const formId = useId();
  const [submitted, setSubmitted] = useState<Trip | null>(null);
  const [openFor, setOpenFor] = useState<number | null>(null);
  const summary = planKey === null ? null : submitted;
  const open = summary === null || openFor === planKey;
  const [draft, setDraft] = useState<Draft>(() => ({
    origin: null,
    destination: null,
    departure: toLocalInputValue(nextQuarterHour(new Date())),
    load: "",
    interval: 25,
  }));
  const [localErrors, setLocalErrors] = useState<FieldErrors>({});
  const errors: FieldErrors = { ...serverErrors, ...localErrors };
  const departure = fromLocalInputValue(draft.departure);
  const update = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));

  const submit = (next: Draft) => {
    const result = parseDraft(next);
    if ("errors" in result) {
      setLocalErrors(result.errors);
      return;
    }
    setLocalErrors({});
    setSubmitted(result.trip);
    onPlan(toRequest(result.trip));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(draft);
  };

  const planExample = (example: (typeof EXAMPLES)[number]) => {
    const next = {
      ...draft,
      ...example,
      load: draft.load.trim() === "" ? EXAMPLE_LOAD : draft.load,
    };
    setDraft(next);
    submit(next);
  };

  return (
    <Box sx={{ display: "grid", gap: "16px" }}>
      {summary !== null && (
        <TripSummary
          trip={summary}
          open={open}
          formId={formId}
          onToggle={() => setOpenFor(open ? null : planKey)}
        />
      )}
      <Box
        component="form"
        id={formId}
        noValidate
        onSubmit={onSubmit}
        sx={{ display: open ? "grid" : "none", gap: "16px" }}
      >
        <PlaceField
          label="Origin"
          value={draft.origin}
          onChange={(origin) => update({ origin })}
          error={errors.origin}
        />
        <PlaceField
          label="Destination"
          value={draft.destination}
          onChange={(destination) => update({ destination })}
          error={errors.destination}
        />

        <TextField
          label="Departure"
          type="datetime-local"
          value={draft.departure}
          onChange={(event) => update({ departure: event.target.value })}
          error={errors.departure_at !== undefined}
          helperText={errors.departure_at}
          slotProps={{
            input: {
              endAdornment: departure !== null && (
                <InputAdornment position="end">{zoneName(departure)}</InputAdornment>
              ),
            },
          }}
        />

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.25fr)",
            alignItems: "start",
            gap: "12px",
          }}
        >
          <TextField
            label="Load weight (lb)"
            value={draft.load}
            onChange={(event) => update({ load: event.target.value })}
            error={errors.load_weight_lb !== undefined}
            helperText={errors.load_weight_lb}
            placeholder="e.g. 42,000"
            slotProps={{ htmlInput: { inputMode: "numeric", autoComplete: "off" } }}
          />
          <Box>
            <Typography
              id="interval-label"
              component="span"
              sx={{
                display: "block",
                mb: "6px",
                fontSize: 12,
                fontWeight: 600,
                lineHeight: "16px",
                letterSpacing: "0.02em",
                color: color.textMuted,
              }}
            >
              Sample every
            </Typography>
            <ToggleButtonGroup
              aria-labelledby="interval-label"
              exclusive
              fullWidth
              value={draft.interval}
              onChange={(_, value: unknown) => {
                const interval = INTERVALS.find((each) => each === value);
                if (interval !== undefined) update({ interval });
              }}
            >
              {INTERVALS.map((miles) => (
                <ToggleButton key={miles} value={miles}>
                  {miles} mi
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            {errors.sample_interval_mi !== undefined && (
              <FormHelperText error>{errors.sample_interval_mi}</FormHelperText>
            )}
          </Box>
        </Box>

        <Button
          type="submit"
          variant="contained"
          size="large"
          loading={pending}
          loadingPosition="start"
        >
          Plan routes
        </Button>

        {showExamples && (
          <Box sx={{ display: "grid", gap: "8px" }}>
            <Typography
              component="span"
              sx={{ fontSize: 12, fontWeight: 600, color: color.textMuted }}
            >
              Or try an example trip
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {EXAMPLES.map((example) => (
                <Button
                  key={example.origin.name}
                  variant="outlined"
                  size="small"
                  onClick={() => planExample(example)}
                  disabled={pending}
                  sx={{
                    px: "12px",
                    borderColor: color.line,
                    color: color.text,
                    fontWeight: 600,
                    "&:hover": { borderColor: color.lineStrong, background: color.raisedHover },
                  }}
                >
                  {example.origin.name} to {example.destination.name}
                </Button>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}
