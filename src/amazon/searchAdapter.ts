import type { AppConfig } from "../config.js";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import type { ProductSummary } from "../domain/types.js";
import { notImplemented } from "../errors.js";

export interface SearchProductsParams {
  query: string;
  minPriceInr?: number;
  maxPriceInr?: number;
  primeOnly?: boolean;
  sort?: "relevance" | "price_asc" | "price_desc" | "rating" | "newest";
  page?: number;
}

export class SearchAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async searchProducts(_params: SearchProductsParams): Promise<ProductSummary[]> {
    // TODO(PR): Build amazon.in search URL, navigate via queue, parse search result cards.
    void this.config;
    void this.browser;
    void this.queue;
    notImplemented("SearchAdapter.searchProducts");
  }
}
