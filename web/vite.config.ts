/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), tailwindcss()],
  build: {
    // @hpcc-js/wasm-graphviz ships Graphviz as one ~830 kB prebuilt bundle with
    // embedded WASM; it is lazy-loaded and cannot be split further.
    chunkSizeWarningLimit: 850,
  },
  server: {
    fs: {
      allow: [".."],
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
