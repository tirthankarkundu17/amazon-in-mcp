import crypto from "node:crypto";
import { AmazonMcpError } from "../errors.js";
import type { CheckoutIntent, CheckoutIntentState, CheckoutSnapshot } from "./types.js";

const VALID_TRANSITIONS: Record<CheckoutIntentState, readonly CheckoutIntentState[]> = {
  PREPARED: ["VERIFYING", "SUBMITTING", "CANCELLED", "EXPIRED", "ABORTED_MISMATCH"],
  VERIFYING: ["SUBMITTING", "ABORTED_MISMATCH", "CANCELLED", "EXPIRED"],
  SUBMITTING: ["HUMAN_PAYMENT_REQUIRED", "PLACED", "ABORTED_MISMATCH", "UNCERTAIN"],
  HUMAN_PAYMENT_REQUIRED: ["PLACED", "CANCELLED", "UNCERTAIN"],
  PLACED: [],
  CANCELLED: [],
  EXPIRED: [],
  ABORTED_MISMATCH: [],
  UNCERTAIN: [],
};

export function computeSnapshotHash(snapshot: CheckoutSnapshot): string {
  const canonicalItems = [...snapshot.items]
    .map((item) => ({
      asin: item.asin.trim().toUpperCase(),
      title: item.title.trim(),
      variant: item.variant?.trim() ?? "",
      seller: item.seller?.trim() ?? "",
      qty: item.qty,
      unitPriceInr: Math.round(item.unitPriceInr * 100) / 100,
    }))
    .sort((a, b) =>
      `${a.asin}|${a.variant}|${a.seller}|${a.title}`.localeCompare(
        `${b.asin}|${b.variant}|${b.seller}|${b.title}`,
      ),
    );

  const canonical = {
    items: canonicalItems,
    shippingAddressLabel: snapshot.shippingAddressLabel.trim(),
    paymentMethodLabel: snapshot.paymentMethodLabel.trim(),
    deliveryFeeInr: Math.round(snapshot.deliveryFeeInr * 100) / 100,
    discountInr: Math.round(snapshot.discountInr * 100) / 100,
    grandTotalInr: Math.round(snapshot.grandTotalInr * 100) / 100,
    deliveryEstimate: snapshot.deliveryEstimate?.trim() ?? "",
  };

  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export class CheckoutIntentStore {
  private readonly intents = new Map<string, CheckoutIntent>();

  constructor(private readonly defaultTtlSeconds: number) {}

  computeSnapshotHash(snapshot: CheckoutSnapshot): string {
    return computeSnapshotHash(snapshot);
  }

  createIntent(snapshot: CheckoutSnapshot, nowMs = Date.now()): CheckoutIntent {
    const id = `intent_${crypto.randomBytes(12).toString("hex")}`;
    const snapshotHash = this.computeSnapshotHash(snapshot);
    const expiresAtMs = nowMs + this.defaultTtlSeconds * 1000;

    const intent: CheckoutIntent = {
      id,
      state: "PREPARED",
      snapshot,
      snapshotHash,
      createdAtMs: nowMs,
      expiresAtMs,
    };

    this.intents.set(id, intent);
    return intent;
  }

  getIntent(intentId: string, nowMs = Date.now()): CheckoutIntent | undefined {
    const intent = this.intents.get(intentId);
    if (!intent) {
      return undefined;
    }
    if (intent.state === "PREPARED" && nowMs >= intent.expiresAtMs) {
      intent.state = "EXPIRED";
    }
    return intent;
  }

  transitionState(intentId: string, nextState: CheckoutIntentState): CheckoutIntent {
    const intent = this.getIntent(intentId);
    if (!intent) {
      throw new AmazonMcpError("INTENT_INVALID_OR_EXPIRED", `Checkout intent ${intentId} not found.`);
    }
    if (intent.state === "EXPIRED") {
      throw new AmazonMcpError("INTENT_INVALID_OR_EXPIRED", `Checkout intent ${intentId} has expired.`);
    }

    const allowed = VALID_TRANSITIONS[intent.state];
    if (!allowed.includes(nextState)) {
      throw new AmazonMcpError(
        "INTENT_INVALID_OR_EXPIRED",
        `Cannot transition checkout intent ${intentId} from ${intent.state} to ${nextState}.`,
      );
    }

    intent.state = nextState;
    return intent;
  }

  cancelIntent(intentId: string): CheckoutIntent {
    const intent = this.getIntent(intentId);
    if (!intent) {
      throw new AmazonMcpError("INTENT_INVALID_OR_EXPIRED", `Checkout intent ${intentId} not found.`);
    }
    if (intent.state === "CANCELLED") {
      return intent;
    }
    return this.transitionState(intentId, "CANCELLED");
  }
}
