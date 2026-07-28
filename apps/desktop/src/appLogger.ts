import fs from "node:fs";
import path from "node:path";

const LOG_DIR = "logs";
const LOG_FILE = "hr-transcribe.log";
const MAX_READ_BYTES = 512 * 1024;

let logFilePath: string | null = null;

export function initAppLogger(userDataDir: string): string {
  const logsDir = path.join(userDataDir, LOG_DIR);
  fs.mkdirSync(logsDir, { recursive: true });
  logFilePath = path.join(logsDir, LOG_FILE);
  return logFilePath;
}

export function getLogFilePath(): string {
  if (!logFilePath) {
    throw new Error("Logger not initialized");
  }
  return logFilePath;
}

export function getLogDirectory(): string {
  return path.dirname(getLogFilePath());
}

function appendLine(level: string, message: string, extra?: Record<string, unknown>): void {
  if (!logFilePath) return;
  const ts = new Date().toISOString();
  let line = `${ts} [${level}] ${message}`;
  if (extra && Object.keys(extra).length > 0) {
    line += ` ${JSON.stringify(extra)}`;
  }
  line += "\n";
  try {
    fs.appendFileSync(logFilePath, line, "utf8");
  } catch {
    // ignore write failures
  }
}

export function logInfo(message: string, extra?: Record<string, unknown>): void {
  appendLine("INFO", message, extra);
}

export function logWarn(message: string, extra?: Record<string, unknown>): void {
  appendLine("WARN", message, extra);
}

export function logError(message: string, extra?: Record<string, unknown>): void {
  appendLine("ERROR", message, extra);
}

export function readLogTail(maxBytes = MAX_READ_BYTES): string {
  const filePath = getLogFilePath();
  if (!fs.existsSync(filePath)) return "";
  const stat = fs.statSync(filePath);
  if (stat.size <= maxBytes) {
    return fs.readFileSync(filePath, "utf8");
  }
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(maxBytes);
    fs.readSync(fd, buf, 0, maxBytes, stat.size - maxBytes);
    return `… (zobrazeno posledních ${maxBytes} bajtů z ${stat.size})\n\n${buf.toString("utf8")}`;
  } finally {
    fs.closeSync(fd);
  }
}
