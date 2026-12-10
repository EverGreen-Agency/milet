import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      include: [
        "src/middleware.ts",
        "src/domain/*.ts",
        "src/app/api/**/*.ts",
        "src/lib/aneel-tariffs.ts",
        "src/lib/diagnostic-draft.ts",
        "src/lib/experiment-event-store.ts",
        "src/lib/portal-auth.ts",
        "src/lib/postgres.ts",
        "src/lib/resend-mailer.ts",
        "src/lib/s3-storage.ts",
        "src/lib/solar-sizing.ts"
      ],
      exclude: ["src/**/*.test.{ts,tsx}"],
      reporter: ["text", "json", "html"],
      thresholds: {
        lines: 100,
        functions: 100,
        branches: 100,
        statements: 100
      }
    }
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  }
});
