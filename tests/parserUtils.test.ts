import { describe, expect, it } from "vitest";
import {
  cleanText,
  extractAsin,
  extractOrderDateFromText,
  extractOrderTotalFromText,
  parseInrPrice,
  parseRating,
  parseReviewCount,
} from "../src/amazon/parserUtils.js";
import { buildSearchUrl } from "../src/amazon/searchAdapter.js";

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

  it("parses ratings and review counts", () => {
    expect(parseRating("4.3 out of 5 stars")).toBe(4.3);
    expect(parseRating("4.5")).toBe(4.5);
    expect(parseRating("No rating")).toBeNull();

    expect(parseReviewCount("1,234 ratings")).toBe(1234);
    expect(parseReviewCount("(2.5K)")).toBe(2500);
    expect(parseReviewCount("1.2M")).toBe(1_200_000);
    expect(parseReviewCount("")).toBeNull();
  });

  it("builds amazon.in search URLs with filters and sorting", () => {
    const url = new URL(
      buildSearchUrl("https://www.amazon.in", {
        query: "mechanical keyboard",
        minPriceInr: 2000,
        maxPriceInr: 5000,
        primeOnly: true,
        sort: "price_asc",
        page: 2,
      }),
    );

    expect(url.pathname).toBe("/s");
    expect(url.searchParams.get("k")).toBe("mechanical keyboard");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("s")).toBe("price-asc-rank");
    expect(url.searchParams.get("rh")).toBe("p_85:10440599031,p_36:200000-500000");
  });
});
