import type { AppConfig } from "../config.js";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import type { CartSummary } from "../domain/types.js";
import { notImplemented } from "../errors.js";

export class CartAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async getCart(): Promise<CartSummary> {
    // TODO(PR): Navigate to /gp/cart/view.html and parse active items & subtotal.
    void this.config;
    void this.browser;
    void this.queue;
    notImplemented("CartAdapter.getCart");
  }

  async addToCart(_asinOrUrl: string, _quantity: number): Promise<CartSummary> {
    // TODO(PR): Load PDP, select quantity, click add-to-cart, return updated cart.
    notImplemented("CartAdapter.addToCart");
  }

  async updateCartItem(_asin: string, _quantity: number): Promise<CartSummary> {
    // TODO(PR): Update item quantity in cart (0 removes item).
    notImplemented("CartAdapter.updateCartItem");
  }

  async removeCartItem(_asin: string): Promise<CartSummary> {
    // TODO(PR): Remove item by ASIN from cart.
    notImplemented("CartAdapter.removeCartItem");
  }
}
