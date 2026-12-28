import type { AppConfig } from "../config.js";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import type { OrderDetails, OrderSummary } from "../domain/types.js";
import { notImplemented } from "../errors.js";

export interface ListOrdersParams {
  timeFilter?: string;
  limit?: number;
  statusFilter?: "all" | "open" | "delivered" | "cancelled";
}

export class OrdersAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async listOrders(_params?: ListOrdersParams): Promise<OrderSummary[]> {
    // TODO(PR): Navigate to /your-orders/orders, verify auth, parse order cards.
    void this.config;
    void this.browser;
    void this.queue;
    notImplemented("OrdersAdapter.listOrders");
  }

  async getOrderDetails(_orderId: string): Promise<OrderDetails> {
    // TODO(PR): Load order details / tracking page for orderId and redact PII.
    notImplemented("OrdersAdapter.getOrderDetails");
  }
}
