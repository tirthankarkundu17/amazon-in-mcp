import type { AppConfig } from "../config.js";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import type { CheckoutSnapshot, OrderConfirmationResult } from "../domain/types.js";
import { notImplemented } from "../errors.js";

export interface PrepareOrderParams {
  buyNowAsin?: string;
  quantity?: number;
}

export class CheckoutAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async scrapeCheckoutSnapshot(_params?: PrepareOrderParams): Promise<CheckoutSnapshot> {
    // TODO(PR): Navigate to checkout (without placing order) and extract immutable snapshot.
    void this.config;
    void this.browser;
    void this.queue;
    notImplemented("CheckoutAdapter.scrapeCheckoutSnapshot");
  }

  async submitOrHandoffOrder(_expectedSnapshotHash: string): Promise<OrderConfirmationResult> {
    // TODO(PR): Re-verify live checkout snapshot hash, then either hand off in visible browser
    // or click Place Order and detect confirmation / RBI 2FA/UPI/OTP handoff.
    notImplemented("CheckoutAdapter.submitOrHandoffOrder");
  }

  async leaveCheckout(): Promise<void> {
    // TODO(PR): Navigate away from checkout when an intent is cancelled.
    notImplemented("CheckoutAdapter.leaveCheckout");
  }
}
