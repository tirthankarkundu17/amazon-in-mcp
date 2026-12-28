import { notImplemented } from "../errors.js";

export function assertWithinSpendCap(_amountInr: number, _maxOrderAmountInr: number): void {
  // TODO(PR): Throw AmazonMcpError("SPEND_CAP_EXCEEDED", ...) when amount exceeds cap.
  notImplemented("assertWithinSpendCap");
}

export function redactPii(_input: string): string {
  // TODO(PR): Redact Indian phone numbers, emails, full street addresses, and card tokens.
  notImplemented("redactPii");
}
