import type { AppConfig } from "../config.js";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import type { ProductDetails } from "../domain/types.js";
import { notImplemented } from "../errors.js";

export class ProductAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async getProductDetails(_asinOrUrl: string): Promise<ProductDetails> {
    // TODO(PR): Extract ASIN, load /dp/<ASIN>, parse price, seller, variants, bullets, ETA.
    void this.config;
    void this.browser;
    void this.queue;
    notImplemented("ProductAdapter.getProductDetails");
  }

  async setDeliveryPincode(_pincode: string): Promise<{ pincode: string; locationLabel: string }> {
    // TODO(PR): Open location popover and apply 6-digit Indian pincode.
    notImplemented("ProductAdapter.setDeliveryPincode");
  }
}
