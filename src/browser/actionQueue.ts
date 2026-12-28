import { notImplemented } from "../errors.js";

export class ActionQueue {
  constructor(
    private readonly minDelayMs: number,
    private readonly maxDelayMs: number,
  ) {}

  async enqueue<T>(_task: () => Promise<T>): Promise<T> {
    // TODO(PR): Serialize execution via FIFO promise chain and enforce jittered pacing delay.
    void this.minDelayMs;
    void this.maxDelayMs;
    notImplemented("ActionQueue.enqueue");
  }
}
