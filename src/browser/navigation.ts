import type { Page } from "playwright";
import { AmazonMcpError } from "../errors.js";
import { logger } from "../logger.js";

const TRANSIENT_NETWORK_ERRORS = [
  "ERR_CONNECTION_RESET",
  "ERR_TIMED_OUT",
  "ERR_NETWORK_CHANGED",
  "Timeout",
];

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return TRANSIENT_NETWORK_ERRORS.some((token) => msg.includes(token));
}

export async function safeGoto(
  page: Page,
  url: string,
  options?: { timeoutMs?: number },
): Promise<{ status: number | null; url: string }> {
  const timeout = options?.timeoutMs ?? 30_000;
  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout });
      const status = response?.status() ?? null;
      if (status === 429 || status === 503) {
        throw new AmazonMcpError("RATE_LIMITED", `Amazon returned HTTP ${status} for ${url}`, {
          retryable: true,
          details: { status, url },
        });
      }
      return { status, url: page.url() };
    } catch (err) {
      if (err instanceof AmazonMcpError) {
        throw err;
      }
      lastError = err;
      if (attempt === 1 && isTransientError(err)) {
        logger.warn("Transient navigation error, retrying once", {
          url,
          error: err instanceof Error ? err.message : String(err),
        });
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
