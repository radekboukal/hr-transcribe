import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const packageRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@hr-transcribe/core": path.resolve(packageRoot, "../core/src/index.ts"),
      "@hr-transcribe/artifacts": path.resolve(packageRoot, "../artifacts/src/index.ts"),
    },
  },
  test: {
    server: {
      deps: {
        inline: ["@hr-transcribe/core", "@hr-transcribe/artifacts"],
      },
    },
  },
});
