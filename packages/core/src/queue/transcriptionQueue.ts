import type { LanguageCode, TranscribeProgress } from "../types.js";

/**
 * Serial FIFO queue for batch transcription. Pure state — the runner that actually
 * calls the STT backend lives in the desktop app, so this stays unit-testable.
 *
 * Whisper saturates the CPU or GPU on its own, so items run one at a time; running
 * them in parallel makes the whole batch slower, not faster.
 */

export type QueueItemStatus =
  | "pending"
  | "running"
  | "done"
  | "error"
  | "cancelled";

export interface QueueItem {
  id: string;
  audioPath: string;
  fileName: string;
  language: LanguageCode;
  templateSection?: string;
  status: QueueItemStatus;
  progress: TranscribeProgress | null;
  transcriptPath?: string;
  error?: string;
  addedAt: number;
  startedAt?: number;
  finishedAt?: number;
}

export interface QueueSnapshot {
  items: QueueItem[];
  running: boolean;
  pendingCount: number;
  doneCount: number;
  errorCount: number;
}

export interface AddQueueItemInput {
  audioPath: string;
  language: LanguageCode;
  templateSection?: string;
}

function fileNameOf(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const index = normalized.lastIndexOf("/");
  return index >= 0 ? normalized.slice(index + 1) : filePath;
}

const FINISHED: ReadonlySet<QueueItemStatus> = new Set<QueueItemStatus>([
  "done",
  "error",
  "cancelled",
]);

export function isFinishedStatus(status: QueueItemStatus): boolean {
  return FINISHED.has(status);
}

export class TranscriptionQueue {
  private items: QueueItem[] = [];
  private sequence = 0;
  private runningId: string | null = null;

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Adds items, skipping paths already queued or running. Returns the added ones. */
  add(inputs: AddQueueItemInput[]): QueueItem[] {
    const active = new Set(
      this.items
        .filter((item) => !isFinishedStatus(item.status))
        .map((item) => item.audioPath)
    );

    const added: QueueItem[] = [];
    for (const input of inputs) {
      if (active.has(input.audioPath)) continue;
      active.add(input.audioPath);
      this.sequence += 1;
      const item: QueueItem = {
        id: `q${this.sequence}`,
        audioPath: input.audioPath,
        fileName: fileNameOf(input.audioPath),
        language: input.language,
        templateSection: input.templateSection,
        status: "pending",
        progress: null,
        addedAt: this.now(),
      };
      this.items.push(item);
      added.push(item);
    }
    return added;
  }

  /** Removes a pending or finished item. A running item is cancelled instead. */
  remove(id: string): boolean {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) return false;
    if (item.status === "running") {
      return this.markCancelled(id);
    }
    this.items = this.items.filter((candidate) => candidate.id !== id);
    return true;
  }

  clearFinished(): number {
    const before = this.items.length;
    this.items = this.items.filter((item) => !isFinishedStatus(item.status));
    return before - this.items.length;
  }

  /** Marks every pending item as cancelled; the running one is left to its AbortSignal. */
  cancelPending(): number {
    let count = 0;
    for (const item of this.items) {
      if (item.status !== "pending") continue;
      item.status = "cancelled";
      item.finishedAt = this.now();
      count += 1;
    }
    return count;
  }

  nextPending(): QueueItem | null {
    return this.items.find((item) => item.status === "pending") ?? null;
  }

  markRunning(id: string): QueueItem | null {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item || item.status !== "pending") return null;
    item.status = "running";
    item.startedAt = this.now();
    item.progress = null;
    this.runningId = id;
    return item;
  }

  updateProgress(id: string, progress: TranscribeProgress): void {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item || item.status !== "running") return;
    item.progress = progress;
  }

  markDone(id: string, transcriptPath?: string): void {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) return;
    item.status = "done";
    item.transcriptPath = transcriptPath;
    item.finishedAt = this.now();
    item.progress = null;
    if (this.runningId === id) this.runningId = null;
  }

  markError(id: string, error: string): void {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) return;
    item.status = "error";
    item.error = error;
    item.finishedAt = this.now();
    item.progress = null;
    if (this.runningId === id) this.runningId = null;
  }

  markCancelled(id: string): boolean {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item || isFinishedStatus(item.status)) return false;
    item.status = "cancelled";
    item.finishedAt = this.now();
    item.progress = null;
    if (this.runningId === id) this.runningId = null;
    return true;
  }

  runningItemId(): string | null {
    return this.runningId;
  }

  snapshot(): QueueSnapshot {
    return {
      items: this.items.map((item) => ({ ...item })),
      running: this.runningId != null,
      pendingCount: this.items.filter((item) => item.status === "pending").length,
      doneCount: this.items.filter((item) => item.status === "done").length,
      errorCount: this.items.filter((item) => item.status === "error").length,
    };
  }
}
