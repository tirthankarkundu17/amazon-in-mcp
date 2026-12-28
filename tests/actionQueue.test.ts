import { describe, expect, it } from "vitest";
import { ActionQueue } from "../src/browser/actionQueue.js";

describe("ActionQueue", () => {
  it("executes tasks sequentially in FIFO order and recovers from errors", async () => {
    const queue = new ActionQueue(0, 0);
    const events: string[] = [];

    const p1 = queue.enqueue(async () => {
      events.push("start-1");
      await new Promise((r) => setTimeout(r, 15));
      events.push("end-1");
      return 1;
    });

    const p2 = queue
      .enqueue(async () => {
        events.push("start-2-fail");
        throw new Error("boom");
      })
      .catch((err: Error) => err.message);

    const p3 = queue.enqueue(async () => {
      events.push("start-3");
      return 3;
    });

    expect(await p1).toBe(1);
    expect(await p2).toBe("boom");
    expect(await p3).toBe(3);
    expect(events).toEqual(["start-1", "end-1", "start-2-fail", "start-3"]);
  });
});
