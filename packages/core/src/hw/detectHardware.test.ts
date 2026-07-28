import { afterEach, describe, expect, it, vi } from "vitest";
import { detectHardware } from "./detectHardware.js";

describe("detectHardware", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports darwin arm64 with metal when platform mocked", async () => {
    vi.stubGlobal("process", {
      ...process,
      platform: "darwin",
      arch: "arm64",
    });
    const hw = await detectHardware();
    expect(hw.os).toBe("darwin");
    expect(hw.arch).toBe("arm64");
    expect(hw.cpuLogicalCores).toBeGreaterThan(0);
    expect(hw.gpuCount).toBe(1);
    expect(hw.accelerationsAvailable).toContain("metal");
    expect(hw.accelerationsAvailable).toContain("cpu");
  });
});
