import { describe, expect, it } from "vitest";
import {
  cleanText,
  extractAsin,
  extractOrderDateFromText,
  extractOrderTotalFromText,
  parseInrPrice,
} from "../src/amazon/parserUtils.js";

describe("parserUtils", () => {
  it("parses Indian Rupee prices accurately", () => {
    expect(parseInrPrice("₹1,24,999.00")).toBe(124999);
    expect(parseInrPrice("Rs. 499.50")).toBe(499.5);
    expect(parseInrPrice("₹ 1,299")).toBe(1299);
    expect(parseInrPrice("Currently unavailable")).toBeNull();
    expect(parseInrPrice(null)).toBeNull();
  });

  it("extracts ASIN from raw ASINs and amazon.in URLs", () => {
    expect(extractAsin("b09g9fphy6")).toBe("B09G9FPHY6");
    expect(extractAsin("https://www.amazon.in/dp/B09G9FPHY6?ref=sr_1_1")).toBe("B09G9FPHY6");
    expect(extractAsin("https://www.amazon.in/Some-Product/gp/product/B08N5WRWNW/ref=oh")).toBe("B08N5WRWNW");
    expect(extractAsin("https://www.amazon.in/gp/aw/d/B07FZ8S74R")).toBe("B07FZ8S74R");
    expect(extractAsin("not-an-asin")).toBeNull();
  });

  it("cleans whitespace", () => {
    expect(cleanText("  Hello   \n  Amazon\tIndia  ")).toBe("Hello Amazon India");
    expect(cleanText(undefined)).toBe("");
  });

  it("extracts order date from header and invoice text", () => {
    expect(extractOrderDateFromText("Order placed 12 December 2026 Total ₹1,499.00")).toBe("12 December 2026");
    expect(extractOrderDateFromText("Ordered on 2 November 2026")).toBe("2 November 2026");
    expect(extractOrderDateFromText("")).toBe("");
  });

  it("extracts order total from header and summary text", () => {
    expect(extractOrderTotalFromText("Order placed 12 December 2026 Total ₹1,499.00 Ship to Tirthankar")).toBe(1499);
    expect(extractOrderTotalFromText("Grand Total: Rs. 2,349.50")).toBe(2349.5);
    expect(extractOrderTotalFromText("No price here")).toBeNull();
  });
});
