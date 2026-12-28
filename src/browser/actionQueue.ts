import { logger } from "../logger.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ActionQueue {
  private tail: Promise<void> = Promise.resolve();
  private lastRunCompletedAt = 0;

  constructor(
    private readonly minDelayMs: number,
    private readonly maxDelayMs: number,
  ) {}

  async enqueue<T>(task: () => Promise<T>): Promise<T> {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;
    try {
      await this.waitForPacing();
      return await task();
    } finally {
      this.lastRunCompletedAt = Date.now();
      release();
    }
  }

  private async waitForPacing(): Promise<void> {
    if (this.lastRunCompletedAt === 0 || this.maxDelayMs <= 0) {
      return;
    }
    const min = Math.max(0, this.minDelayMs);
    const max = Math.max(min, this.maxDelayMs);
    const targetGap = min + Math.floor(Math.random() * (max - min + 1));
    const elapsed = Date.now() - this.lastRunCompletedAt;
    const remaining = targetGap - elapsed;
    if (remaining > 0) {
      logger.debug("Pacing browser action", { delayMs: remaining });
      await sleep(remaining);
    }
  }
}
