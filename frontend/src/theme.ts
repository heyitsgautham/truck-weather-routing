import { alpha, createTheme } from "@mui/material/styles";

import { RISK } from "./lib/risk";

export const color = {
  canvas: "#090c10",
  panel: "#0d1116",
  raised: "#131920",
  raisedHover: "#19212b",
  line: "#1f2833",
  lineStrong: "#2e3a47",
  text: "#e8eef4",
  textMuted: "#9aa8b8",
  textFaint: "#7a8a9e",
  ice: "#8fd0ff",
  iceBright: "#c6e8ff",
  iceInk: "#03111d",
  routeSelected: "#f2f9ff",
  routeAlternate: "#56718f",
  danger: RISK.severe.color,
} as const;

export const font = {
  sans: '"Overpass Variable", "Overpass", system-ui, sans-serif',
  mono: '"Overpass Mono", ui-monospace, "SF Mono", Menlo, monospace',
} as const;

const focusRing = `0 0 0 2px ${color.panel}, 0 0 0 4px ${alpha(color.ice, 0.7)}`;

export const theme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: color.ice, contrastText: color.iceInk },
    error: { main: color.danger },
    background: { default: color.canvas, paper: color.raised },
    text: { primary: color.text, secondary: color.textMuted, disabled: color.textFaint },
    divider: color.line,
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: font.sans,
    fontSize: 14,
    button: { textTransform: "none", fontWeight: 700, letterSpacing: "0.01em" },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ":root": { colorScheme: "dark" },
        body: { background: color.canvas, WebkitFontSmoothing: "antialiased" },
        "::selection": { background: alpha(color.ice, 0.3), color: color.text },
        "*": { scrollbarWidth: "thin", scrollbarColor: `${color.lineStrong} transparent` },
        ":focus-visible": { outline: "none" },
        "@keyframes rise": {
          from: { opacity: 0, transform: "translateY(6px)" },
          to: { opacity: 1, transform: "none" },
        },
        ".maplibregl-map": { fontFamily: font.sans },
        ".maplibregl-ctrl-group": {
          background: `${color.panel} !important`,
          border: `1px solid ${color.line}`,
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.4) !important",
        },
        ".maplibregl-ctrl-group button + button": {
          borderTop: `1px solid ${color.line} !important`,
        },
        ".maplibregl-ctrl-group button .maplibregl-ctrl-icon": { filter: "invert(0.85)" },
        ".maplibregl-ctrl button:not(:disabled):hover": { background: color.raisedHover },
        ".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib": {
          margin: "0 16px 4px 0 !important",
          padding: 0,
          background: "none !important",
          fontSize: 11,
          lineHeight: "16px",
          color: color.textFaint,
        },
        ".maplibregl-ctrl-attrib a": { color: color.textFaint },
        ".maplibregl-popup": { zIndex: 5 },
        ".maplibregl-popup-content": {
          padding: "10px 12px",
          background: color.raised,
          border: `1px solid ${color.lineStrong}`,
          borderRadius: 10,
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.5)",
          color: color.text,
        },
        ".maplibregl-popup-tip": { display: "none" },
      },
    },
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 8,
          minHeight: 40,
          "&.Mui-focusVisible": { boxShadow: focusRing },
          variants: [
            {
              props: { variant: "contained" },
              style: {
                "&:hover": { background: color.iceBright },
                "&.Mui-disabled": { background: alpha(color.ice, 0.35), color: color.iceInk },
              },
            },
            { props: { size: "small" }, style: { minHeight: 32 } },
          ],
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { "&.Mui-focusVisible": { boxShadow: focusRing } },
      },
    },
    MuiTextField: {
      defaultProps: { fullWidth: true, slotProps: { inputLabel: { shrink: true } } },
    },
    MuiFormControl: {
      styleOverrides: { root: { display: "flex" } },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          position: "static",
          transform: "none",
          marginBottom: 6,
          fontSize: 12,
          fontWeight: 600,
          lineHeight: "16px",
          letterSpacing: "0.02em",
          color: color.textMuted,
          "&.Mui-focused": { color: color.textMuted },
          "&.Mui-error": { color: color.textMuted },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          background: color.raised,
          borderRadius: 8,
          fontSize: 14,
          "& .MuiOutlinedInput-notchedOutline": { top: 0, borderColor: color.line },
          "& .MuiOutlinedInput-notchedOutline legend": { display: "none" },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: color.lineStrong },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: color.ice,
            borderWidth: 1,
            boxShadow: `0 0 0 3px ${alpha(color.ice, 0.16)}`,
          },
          "&.Mui-error .MuiOutlinedInput-notchedOutline": { borderColor: color.danger },
        },
        input: {
          height: 20,
          padding: "10px 12px",
          "&::placeholder": { color: color.textFaint, opacity: 1 },
          "&::-webkit-calendar-picker-indicator": { opacity: 0.6, cursor: "pointer" },
        },
        adornedEnd: { paddingRight: 12 },
      },
    },
    MuiInputAdornment: {
      styleOverrides: {
        root: { color: color.textFaint, fontFamily: font.mono, fontSize: 12 },
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: { margin: "6px 0 0", fontSize: 12, lineHeight: "16px" },
      },
    },
    MuiAutocomplete: {
      styleOverrides: {
        inputRoot: {
          padding: "0 !important",
          "& .MuiAutocomplete-input": { padding: "10px 12px" },
        },
        paper: {
          marginTop: 6,
          background: color.raised,
          border: `1px solid ${color.lineStrong}`,
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.5)",
        },
        listbox: { padding: 4 },
        option: {
          borderRadius: 6,
          minHeight: "40px !important",
          "&.Mui-focused": { background: `${color.raisedHover} !important` },
          '&[aria-selected="true"]': { background: `${alpha(color.ice, 0.12)} !important` },
        },
        noOptions: { color: color.textFaint, fontSize: 13 },
        loading: { color: color.textFaint, fontSize: 13 },
        endAdornment: { right: "8px !important" },
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          display: "grid",
          gridAutoColumns: "1fr",
          gridAutoFlow: "column",
          padding: 3,
          gap: 3,
          background: color.raised,
          border: `1px solid ${color.line}`,
          borderRadius: 8,
        },
        grouped: { border: 0, borderRadius: "6px !important", margin: "0 !important" },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          height: 32,
          padding: "0 6px",
          whiteSpace: "nowrap",
          fontFamily: font.mono,
          fontSize: 13,
          fontWeight: 500,
          wordSpacing: "-0.3em",
          color: color.textMuted,
          textTransform: "none",
          "&:hover": { background: color.raisedHover, color: color.text },
          "&.Mui-selected, &.Mui-selected:hover": {
            background: alpha(color.ice, 0.14),
            color: color.ice,
          },
          "&.Mui-focusVisible": { boxShadow: `inset 0 0 0 2px ${alpha(color.ice, 0.7)}` },
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          alignItems: "flex-start",
          borderRadius: 10,
          fontSize: 13,
          lineHeight: "18px",
          variants: [
            {
              props: { severity: "error" },
              style: {
                background: alpha(color.danger, 0.1),
                border: `1px solid ${alpha(color.danger, 0.35)}`,
                color: color.text,
                "& .MuiAlert-icon": { color: color.danger },
              },
            },
          ],
        },
        icon: { padding: "8px 0", marginRight: 10 },
        message: { padding: "9px 0" },
        action: { paddingTop: 2, marginRight: -4 },
      },
    },
    MuiSkeleton: {
      styleOverrides: { root: { background: color.raised } },
    },
    MuiSlider: {
      styleOverrides: {
        root: { height: 4, padding: "10px 0" },
        rail: { background: color.lineStrong, opacity: 1 },
        track: { background: color.ice, border: 0 },
        thumb: {
          width: 16,
          height: 16,
          background: color.routeSelected,
          border: `3px solid ${color.canvas}`,
          boxShadow: `0 0 0 1px ${color.ice}`,
          "&:hover, &.Mui-focusVisible": { boxShadow: `0 0 0 1px ${color.ice}, ${focusRing}` },
          "&.Mui-active": {
            boxShadow: `0 0 0 1px ${color.ice}, 0 0 0 8px ${alpha(color.ice, 0.2)}`,
          },
          "&::before": { boxShadow: "none" },
        },
      },
    },
  },
});

// Overpass Mono's space is a full cell wide, which spreads "25 h 9 m" apart. Pull words in.
export const numeric = {
  fontFamily: font.mono,
  fontVariantNumeric: "tabular-nums",
  letterSpacing: "-0.02em",
  wordSpacing: "-0.3em",
} as const;
