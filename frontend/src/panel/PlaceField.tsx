import { Autocomplete, Box, TextField } from "@mui/material";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { searchPlaces } from "../api/client";
import { placeKey, placeLabel, type Place } from "../lib/places";
import { color } from "../theme";

const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 250;

function useDebounced(value: string): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return debounced;
}

export function PlaceField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  error: string | undefined;
}) {
  const [input, setInput] = useState("");
  const typed = input.trim();
  const query = useDebounced(typed);
  const searching =
    query.length >= MIN_QUERY_LENGTH && (value === null || query !== placeLabel(value));
  const places = useQuery({
    queryKey: ["places", query],
    queryFn: ({ signal }) => searchPlaces({ query, signal }),
    enabled: searching,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });

  const options = searching ? (places.data ?? []) : value === null ? [] : [value];
  const noOptionsText = () => {
    if (places.isError) return "Place search is unavailable. Try again in a moment.";
    if (typed.length < MIN_QUERY_LENGTH) return "Type at least 3 letters";
    if (places.isFetching || typed !== query) return "Searching…";
    return "No places match";
  };

  return (
    <Autocomplete
      options={options}
      value={value}
      inputValue={input}
      onInputChange={(_, next, reason) => {
        setInput(next);
        // Typed text no longer names the chosen place, so the trip must not keep sending it.
        if (reason === "input" && value !== null) onChange(null);
      }}
      onChange={(_, place) => onChange(place)}
      clearOnBlur={false}
      filterOptions={(all) => all}
      getOptionLabel={placeLabel}
      getOptionKey={placeKey}
      isOptionEqualToValue={(a, b) => placeKey(a) === placeKey(b)}
      noOptionsText={noOptionsText()}
      autoHighlight
      handleHomeEndKeys={false}
      renderOption={({ key, ...props }, place) => (
        <Box component="li" key={key} {...props} sx={{ gap: "8px" }}>
          <Box component="span" sx={{ fontWeight: 600 }}>
            {place.name}
          </Box>
          {place.region !== null && (
            <Box component="span" sx={{ color: color.textFaint, fontSize: 13 }}>
              {place.region}
            </Box>
          )}
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder="City or address"
          error={error !== undefined}
          helperText={error}
        />
      )}
    />
  );
}
