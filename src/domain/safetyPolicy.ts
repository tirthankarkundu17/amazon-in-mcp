import { AmazonMcpError } from "../errors.js";

export function assertWithinSpendCap(amountInr: number, maxOrderAmountInr: number): void {
  if (!Number.isFinite(amountInr) || amountInr < 0) {
    throw new AmazonMcpError("CHECKOUT_DRIFT", `Invalid order amount: ${amountInr}`);
  }
  if (amountInr > maxOrderAmountInr) {
    throw new AmazonMcpError(
      "SPEND_CAP_EXCEEDED",
      `Order total ₹${amountInr} exceeds configured spend cap of ₹${maxOrderAmountInr}.`,
      { details: { amountInr, maxOrderAmountInr } },
    );
  }
}

export function redactPii(input: string): string {
  return input
    // Redact email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]")
    // Redact Indian phone numbers (+91 / 0 prefix / standalone 10-digit starting 6-9)
    .replace(/(?:\+91[\s-]?|0)?[6-9]\d{9}\b/g, "[REDACTED_PHONE]");
}
