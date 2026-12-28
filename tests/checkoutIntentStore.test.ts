import { describe, expect, it } from "vitest";
import { CheckoutIntentStore, computeSnapshotHash } from "../src/domain/checkoutIntentStore.js";
import type { CheckoutSnapshot } from "../src/domain/types.js";

function sampleSnapshot(overrides?: Partial<CheckoutSnapshot>): CheckoutSnapshot {
  return {
    items: [
      {
        asin: "B0C6JZ2ZDN",
        title: "Logitech MX Keys S Combo",
        seller: "Appario Retail Private Ltd",
        qty: 1,
        unitPriceInr: 19279,
      },
    ],
    shippingAddressLabel: "New Town 700157",
    paymentMethodLabel: "UPI",
    deliveryFeeInr: 0,
    discountInr: 0,
    grandTotalInr: 19279,
    deliveryEstimate: "Tomorrow",
    ...overrides,
  };
}

describe("CheckoutIntentStore", () => {
  it("computes deterministic SHA-256 hashes regardless of item order", () => {
    const a = sampleSnapshot({
      items: [
        { asin: "B000000002", title: "Item B", qty: 1, unitPriceInr: 200 },
        { asin: "B000000001", title: "Item A", qty: 2, unitPriceInr: 100 },
      ],
    });
    const b = sampleSnapshot({
      items: [
        { asin: "b000000001", title: "Item A", qty: 2, unitPriceInr: 100 },
        { asin: "b000000002", title: "Item B", qty: 1, unitPriceInr: 200 },
      ],
    });

    expect(computeSnapshotHash(a)).toBe(computeSnapshotHash(b));
  });

  it("detects price and seller drift in snapshot hash", () => {
    const base = sampleSnapshot();
    const priceChanged = sampleSnapshot({ grandTotalInr: 19500 });
    const sellerChanged = sampleSnapshot({
      items: [{ ...base.items[0], seller: "Different Seller Pvt Ltd" }],
    });

    expect(computeSnapshotHash(base)).not.toBe(computeSnapshotHash(priceChanged));
    expect(computeSnapshotHash(base)).not.toBe(computeSnapshotHash(sellerChanged));
  });

  it("expires PREPARED intents past TTL and enforces single-use transitions", () => {
    const store = new CheckoutIntentStore(300);
    const created = store.createIntent(sampleSnapshot(), 1_000_000);
    expect(created.state).toBe("PREPARED");

    const active = store.getIntent(created.id, 1_100_000);
    expect(active?.state).toBe("PREPARED");

    const expired = store.getIntent(created.id, 1_300_001);
    expect(expired?.state).toBe("EXPIRED");
    expect(() => store.transitionState(created.id, "SUBMITTING")).toThrow();
  });

  it("supports valid state transitions and idempotent cancellation", () => {
    const store = new CheckoutIntentStore(300);
    const intent = store.createIntent(sampleSnapshot());

    store.transitionState(intent.id, "SUBMITTING");
    store.transitionState(intent.id, "PLACED");
    expect(store.getIntent(intent.id)?.state).toBe("PLACED");
    expect(() => store.transitionState(intent.id, "CANCELLED")).toThrow();

    const intent2 = store.createIntent(sampleSnapshot());
    const cancelled = store.cancelIntent(intent2.id);
    expect(cancelled.state).toBe("CANCELLED");
    expect(store.cancelIntent(intent2.id).state).toBe("CANCELLED");
  });
});
