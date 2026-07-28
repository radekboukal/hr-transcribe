import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getLogFilePath,
  initAppLogger,
  logInfo,
  readLogTail,
} from "./appLogger.js";

describe("appLogger", () => {
  it("writes and reads log lines", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-log-"));
    initAppLogger(tmp);
    logInfo("test message", { foo: 1 });
    const filePath = getLogFilePath();
    expect(fs.existsSync(filePath)).toBe(true);
    const tail = readLogTail();
    expect(tail).toContain("test message");
    expect(tail).toContain("[INFO]");
  });
});
