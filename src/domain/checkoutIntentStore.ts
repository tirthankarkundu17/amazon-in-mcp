import { notImplemented } from "../errors.js";
import type { CheckoutIntent, CheckoutIntentState, CheckoutSnapshot } from "./types.js";

export class CheckoutIntentStore {
  constructor(private readonly defaultTtlSeconds: number) {}

  computeSnapshotHash(_snapshot: CheckoutSnapshot): string {
    // TODO(PR): Implement deterministic SHA-256 hash over canonicalized CheckoutSnapshot.
    notImplemented("CheckoutIntentStore.computeSnapshotHash");
  }

  createIntent(_snapshot: CheckoutSnapshot): CheckoutIntent {
    // TODO(PR): Generate cryptographically random intent ID, compute hash, store with TTL.
    void this.defaultTtlSeconds;
    notImplemented("CheckoutIntentStore.createIntent");
  }

  getIntent(_intentId: string): CheckoutIntent | undefined {
    // TODO(PR): Lookup intent and mark EXPIRED if past expiresAtMs.
    notImplemented("CheckoutIntentStore.getIntent");
  }

  transitionState(_intentId: string, _nextState: CheckoutIntentState): CheckoutIntent {
    // TODO(PR): Enforce valid state transitions and single-use locking.
    notImplemented("CheckoutIntentStore.transitionState");
  }

  cancelIntent(_intentId: string): CheckoutIntent {
    // TODO(PR): Transition PREPARED intent to CANCELLED.
    notImplemented("CheckoutIntentStore.cancelIntent");
  }
}
