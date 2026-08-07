import { describe, expect, it } from "vitest";
import type { HardwareProfile } from "../types.js";
import {
  cpuPackIdForOs,
  resolvePackChainForOs,
  resolvePackIdForOs,
  selectInstalledPackId,
} from "./resolvePackId.js";

function profile(overrides: Partial<HardwareProfile["prefer"]> = {}): HardwareProfile {
  return {
    id: "test",
    match: { os: ["win32"], arch: ["x64"] },
    prefer: {
      acceleration: "cuda",
      packId: "whisper-win-x64-cuda12",
      packFallbackIds: ["whisper-win-x64-cuda11", "whisper-win-x64-blas"],
      modelId: "model-small",
      languageDefault: "cs",
      ...overrides,
    },
  };
}

describe("resolvePackIdForOs", () => {
  it("remaps a pack belonging to another OS to the local CPU pack", () => {
    expect(resolvePackIdForOs("whisper-darwin-arm64-metal", "win32")).toBe(
      "whisper-win-x64-cpu"
    );
    expect(resolvePackIdForOs("whisper-win-x64-cuda12", "linux")).toBe(
      "whisper-linux-x64-cpu"
    );
  });

  it("keeps a pack that belongs to the current OS", () => {
    expect(resolvePackIdForOs("whisper-win-x64-cuda12", "win32")).toBe(
      "whisper-win-x64-cuda12"
    );
  });

  it("passes through unknown pack ids", () => {
    expect(resolvePackIdForOs("whisper-custom", "linux")).toBe("whisper-custom");
  });
});

describe("resolvePackChainForOs", () => {
  it("orders preferred, fallbacks, then the CPU pack", () => {
    expect(resolvePackChainForOs(profile(), "win32")).toEqual([
      "whisper-win-x64-cuda12",
      "whisper-win-x64-cuda11",
      "whisper-win-x64-blas",
      "whisper-win-x64-cpu",
    ]);
  });

  it("dedupes after OS remapping", () => {
    expect(resolvePackChainForOs(profile(), "linux")).toEqual(["whisper-linux-x64-cpu"]);
  });

  it("always ends with the OS CPU pack", () => {
    const chain = resolvePackChainForOs(
      profile({ packId: "whisper-darwin-arm64-metal", packFallbackIds: [] }),
      "darwin"
    );
    expect(chain.at(-1)).toBe(cpuPackIdForOs("darwin"));
  });
});

describe("selectInstalledPackId", () => {
  const chain = ["cuda12", "cuda11", "blas", "cpu"];

  it("picks the preferred pack when installed", () => {
    expect(selectInstalledPackId(chain, (id) => id === "cuda12")).toEqual({
      packId: "cuda12",
      usingFallback: false,
    });
  });

  it("degrades to the first installed fallback", () => {
    expect(selectInstalledPackId(chain, (id) => id === "blas" || id === "cpu")).toEqual({
      packId: "blas",
      usingFallback: true,
    });
  });

  it("returns the preferred pack when nothing is installed so setup downloads it", () => {
    expect(selectInstalledPackId(chain, () => false)).toEqual({
      packId: "cuda12",
      usingFallback: false,
    });
  });
});
