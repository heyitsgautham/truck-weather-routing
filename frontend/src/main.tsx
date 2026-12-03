import "@fontsource-variable/overpass/wght.css";
import "@fontsource/overpass-mono/400.css";
import "@fontsource/overpass-mono/600.css";

import { CssBaseline, ThemeProvider } from "@mui/material";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MapProvider } from "@vis.gl/react-maplibre";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import { theme } from "./theme";

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root element");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <MapProvider>
          <App />
        </MapProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);
