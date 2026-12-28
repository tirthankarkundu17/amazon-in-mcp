import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { AmazonMcpError } from "../src/errors.js";

describe("amazon-in-mcp scaffold", () => {
  it("loads default non-secret config", () => {
    const config = loadConfig();
    expect(config.baseUrl).toBe("https://www.amazon.in");
    expect(config.checkoutMode).toBe("token_and_browser_handoff");
    expect(config.maxOrderAmountInr).toBeGreaterThan(0);
  });

  it("constructs typed AmazonMcpError", () => {
    const err = new AmazonMcpError("NOT_IMPLEMENTED", "Stub only");
    expect(err.code).toBe("NOT_IMPLEMENTED");
    expect(err.retryable).toBe(false);
  });
});
