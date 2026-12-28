import { describe, expect, it } from "vitest";
import { assertWithinSpendCap, redactPii } from "../src/domain/safetyPolicy.js";
import { AmazonMcpError } from "../src/errors.js";

describe("safetyPolicy", () => {
  it("allows amounts within spend cap and rejects amounts above cap", () => {
    expect(() => assertWithinSpendCap(4999, 5000)).not.toThrow();
    expect(() => assertWithinSpendCap(5000, 5000)).not.toThrow();
    expect(() => assertWithinSpendCap(5001, 5000)).toThrow(AmazonMcpError);
  });

  it("redacts Indian phone numbers and email addresses", () => {
    const raw = "Contact +91 9876543210 or 9123456789, email user.name@example.in";
    const redacted = redactPii(raw);
    expect(redacted).not.toContain("9876543210");
    expect(redacted).not.toContain("9123456789");
    expect(redacted).not.toContain("user.name@example.in");
    expect(redacted).toContain("[REDACTED_PHONE]");
    expect(redacted).toContain("[REDACTED_EMAIL]");
  });
});
