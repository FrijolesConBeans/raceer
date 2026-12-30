import { defineConfig } from "vite";
export default defineConfig({
  root: "client",
  base: "./",
  build: { outDir: "../dist", emptyOutDir: true, chunkSizeWarningLimit: 6000, rolldownOptions: { input: ["client/index.html", "client/check.html"] } },
});
