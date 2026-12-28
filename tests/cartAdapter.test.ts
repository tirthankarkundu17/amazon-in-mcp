import { describe, expect, it } from "vitest";
import { isCartItemInStock, summarizeCartItems } from "../src/amazon/cartAdapter.js";

describe("cartAdapter helpers", () => {
  it("detects out-of-stock availability text", () => {
    expect(isCartItemInStock("In stock")).toBe(true);
    expect(isCartItemInStock("")).toBe(true);
    expect(isCartItemInStock("Currently unavailable.")).toBe(false);
    expect(isCartItemInStock("Out of stock")).toBe(false);
  });

  it("summarizes cart items and falls back to computed subtotal", () => {
    const items = [
      {
        asin: "B0C6K19YBH",
        title: "Logitech MX Keys S",
        quantity: 2,
        unitPriceInr: 10995,
        inStock: true,
      },
      {
        asin: "B09LYZP1LG",
        title: "Logitech MX Keys Mini",
        quantity: 1,
        unitPriceInr: 10799,
        inStock: true,
      },
    ];

    expect(summarizeCartItems(items, null)).toEqual({
      items,
      totalItems: 3,
      subtotalInr: 32789,
    });

    expect(summarizeCartItems(items, 32000)).toEqual({
      items,
      totalItems: 3,
      subtotalInr: 32000,
    });
  });
});
