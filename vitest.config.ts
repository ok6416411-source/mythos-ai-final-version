import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    // Server-Dateien importieren mit Deno-Schreibweise („npm:paket@version“); im Test das installierte Paket nehmen.
    alias: [{ find: "@", replacement: path.resolve(__dirname, "./src") }, { find: /^npm:(@supabase\/supabase-js)@.*$/, replacement: "$1" }],
  },
});
