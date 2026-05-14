import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    global: "globalThis",
  },
  server: {
    proxy: {
      "/ws": {
        target: "http://localhost:8911",
        ws: true,
      },
    },
  },
});
