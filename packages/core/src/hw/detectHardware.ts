import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Acceleration, ArchId, GpuInfo, HardwareInfo, OsId } from "../types.js";

const execFileAsync = promisify(execFile);

function normalizeOs(): OsId {
  const p = process.platform;
  if (p === "darwin" || p === "win32" || p === "linux") return p;
  return "linux";
}

function normalizeArch(): ArchId {
  return process.arch === "arm64" ? "arm64" : "x64";
}

function ramGb(): number {
  return Math.round(os.totalmem() / 1024 ** 3);
}

function cpuLogicalCores(): number {
  if (typeof os.availableParallelism === "function") {
    return Math.max(1, os.availableParallelism());
  }
  return Math.max(1, os.cpus().length);
}

async function detectNvidiaGpus(): Promise<{ gpu: GpuInfo; count: number } | null> {
  try {
    const { stdout } = await execFileAsync(
      "nvidia-smi",
      ["--query-gpu=name", "--format=csv,noheader"],
      { timeout: 5_000, windowsHide: true }
    );
    const lines = stdout
      .trim()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const name = lines[0];
    if (name) return { gpu: { vendor: "nvidia", name }, count: lines.length };
  } catch {
    /* not available */
  }
  return null;
}

function defaultAccelerations(platform: OsId, arch: ArchId, gpu: GpuInfo): Acceleration[] {
  const list: Acceleration[] = ["cpu"];
  if (platform === "darwin" && arch === "arm64" && gpu.vendor === "apple") {
    list.unshift("metal");
  }
  if (gpu.vendor === "nvidia") list.unshift("cuda");
  if (gpu.vendor === "amd" || gpu.vendor === "intel") list.unshift("vulkan");
  return [...new Set(list)];
}

export async function detectHardware(): Promise<HardwareInfo> {
  const platform = normalizeOs();
  const arch = normalizeArch();
  let gpu: GpuInfo = { vendor: "unknown", name: "unknown" };
  let gpuCount = 0;

  if (platform === "darwin" && arch === "arm64") {
    gpu = { vendor: "apple", name: "Apple Silicon" };
    gpuCount = 1;
  } else {
    const nvidia = await detectNvidiaGpus();
    if (nvidia) {
      gpu = nvidia.gpu;
      gpuCount = nvidia.count;
    }
  }

  return {
    os: platform,
    arch,
    ramGb: ramGb(),
    cpuLogicalCores: cpuLogicalCores(),
    gpuCount,
    gpu,
    accelerationsAvailable: defaultAccelerations(platform, arch, gpu),
  };
}
