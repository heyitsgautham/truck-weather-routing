import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: {
    // MapLibre alone is 1.2 MB minified. Its own chunk caches across app deploys and downloads in
    // parallel with the app, and the warning limit sits just above it.
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: "maplibre", test: /node_modules[\\/].*maplibre-gl/ }] },
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    env: { TZ: "America/Chicago" },
  },
});
