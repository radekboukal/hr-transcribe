import { describe, expect, it } from "vitest";
import { TranscriptionQueue } from "./transcriptionQueue.js";

function makeQueue(): TranscriptionQueue {
  let clock = 1000;
  return new TranscriptionQueue(() => (clock += 1));
}

describe("TranscriptionQueue", () => {
  it("adds items and derives the file name", () => {
    const queue = makeQueue();
    const added = queue.add([{ audioPath: "C:\\rec\\pohovor-01.m4a", language: "cs" }]);
    expect(added).toHaveLength(1);
    expect(added[0]!.fileName).toBe("pohovor-01.m4a");
    expect(queue.snapshot().pendingCount).toBe(1);
  });

  it("skips paths that are already queued", () => {
    const queue = makeQueue();
    queue.add([{ audioPath: "/a.wav", language: "cs" }]);
    const second = queue.add([
      { audioPath: "/a.wav", language: "cs" },
      { audioPath: "/b.wav", language: "cs" },
    ]);
    expect(second.map((item) => item.audioPath)).toEqual(["/b.wav"]);
  });

  it("re-accepts a path once its previous run finished", () => {
    const queue = makeQueue();
    const [first] = queue.add([{ audioPath: "/a.wav", language: "cs" }]);
    queue.markRunning(first!.id);
    queue.markDone(first!.id, "/a.txt");
    expect(queue.add([{ audioPath: "/a.wav", language: "cs" }])).toHaveLength(1);
  });

  it("runs items in insertion order", () => {
    const queue = makeQueue();
    queue.add([
      { audioPath: "/a.wav", language: "cs" },
      { audioPath: "/b.wav", language: "cs" },
    ]);
    const first = queue.nextPending();
    expect(first!.audioPath).toBe("/a.wav");
    queue.markRunning(first!.id);
    expect(queue.nextPending()!.audioPath).toBe("/b.wav");
  });

  it("tracks progress only while running", () => {
    const queue = makeQueue();
    const [item] = queue.add([{ audioPath: "/a.wav", language: "cs" }]);
    const progress = {
      phase: "transcribing" as const,
      percent: 40,
      elapsedMs: 100,
      etaMs: null,
      message: "…",
    };
    queue.updateProgress(item!.id, progress);
    expect(queue.snapshot().items[0]!.progress).toBeNull();

    queue.markRunning(item!.id);
    queue.updateProgress(item!.id, progress);
    expect(queue.snapshot().items[0]!.progress).toEqual(progress);
  });

  it("cancels pending items without touching the running one", () => {
    const queue = makeQueue();
    queue.add([
      { audioPath: "/a.wav", language: "cs" },
      { audioPath: "/b.wav", language: "cs" },
      { audioPath: "/c.wav", language: "cs" },
    ]);
    const running = queue.nextPending()!;
    queue.markRunning(running.id);

    expect(queue.cancelPending()).toBe(2);
    const snapshot = queue.snapshot();
    expect(snapshot.items[0]!.status).toBe("running");
    expect(snapshot.items[1]!.status).toBe("cancelled");
    expect(queue.nextPending()).toBeNull();
  });

  it("removing a running item cancels it instead of dropping it", () => {
    const queue = makeQueue();
    const [item] = queue.add([{ audioPath: "/a.wav", language: "cs" }]);
    queue.markRunning(item!.id);
    queue.remove(item!.id);
    const snapshot = queue.snapshot();
    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]!.status).toBe("cancelled");
    expect(queue.runningItemId()).toBeNull();
  });

  it("clearFinished keeps pending and running items", () => {
    const queue = makeQueue();
    const items = queue.add([
      { audioPath: "/a.wav", language: "cs" },
      { audioPath: "/b.wav", language: "cs" },
      { audioPath: "/c.wav", language: "cs" },
    ]);
    queue.markRunning(items[0]!.id);
    queue.markDone(items[0]!.id, "/a.txt");
    queue.markRunning(items[1]!.id);
    queue.markError(items[1]!.id, "boom");

    expect(queue.clearFinished()).toBe(2);
    expect(queue.snapshot().items.map((i) => i.audioPath)).toEqual(["/c.wav"]);
  });

  it("counts outcomes in the snapshot", () => {
    const queue = makeQueue();
    const items = queue.add([
      { audioPath: "/a.wav", language: "cs" },
      { audioPath: "/b.wav", language: "cs" },
    ]);
    queue.markRunning(items[0]!.id);
    queue.markDone(items[0]!.id);
    queue.markRunning(items[1]!.id);
    queue.markError(items[1]!.id, "boom");

    const snapshot = queue.snapshot();
    expect(snapshot).toMatchObject({
      running: false,
      pendingCount: 0,
      doneCount: 1,
      errorCount: 1,
    });
  });
});
