import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findAppRootWithConfig } from "./appPaths.logic.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("findAppRootWithConfig", () => {
  it("finds hr-transcribe root from desktop dist", () => {
    const distDir = path.resolve(__dirname, "..", "dist");
    const root = findAppRootWithConfig(distDir);
    expect(path.join(root, "config", "profiles")).toMatch(/config[\\/]profiles$/);
  });

  it("finds hr-transcribe root from node_modules desktop path", () => {
    const nmDist = path.resolve(
      __dirname,
      "..",
      "..",
      "..",
      "node_modules",
      "@hr-transcribe",
      "desktop",
      "dist"
    );
    const root = findAppRootWithConfig(nmDist);
    expect(root).toMatch(/hr-transcribe$/);
  });
});
