import type { Locator, Page } from "playwright";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import { safeGoto } from "../browser/navigation.js";
import type { AppConfig } from "../config.js";
import { redactPii } from "../domain/safetyPolicy.js";
import type { OrderDetails, OrderLineItem, OrderSummary } from "../domain/types.js";
import { AmazonMcpError } from "../errors.js";
import { detectChallenge } from "./challengeDetector.js";
import {
  cleanText,
  extractAsin,
  extractOrderDateFromText,
  extractOrderTotalFromText,
  parseInrPrice,
} from "./parserUtils.js";
import { SELECTORS } from "./selectors.js";

export interface ListOrdersParams {
  timeFilter?: string;
  limit?: number;
  statusFilter?: "all" | "open" | "delivered" | "cancelled";
}

function normalizeTimeFilter(timeFilter?: string): string | undefined {
  if (!timeFilter) {
    return undefined;
  }
  const trimmed = timeFilter.trim().toLowerCase();
  if (trimmed === "months3") {
    return "months-3";
  }
  return trimmed;
}

function matchesStatusFilter(status: string, filter?: ListOrdersParams["statusFilter"]): boolean {
  if (!filter || filter === "all") {
    return true;
  }
  const lower = status.toLowerCase();
  if (filter === "cancelled") {
    return lower.includes("cancel");
  }
  if (filter === "delivered") {
    return lower.includes("delivered");
  }
  if (filter === "open") {
    return !lower.includes("delivered") && !lower.includes("cancel");
  }
  return true;
}

async function readFirstInScope(scope: Page | Locator, selectors: readonly string[]): Promise<string> {
  for (const selector of selectors) {
    const loc = scope.locator(selector).first();
    const count = await loc.count().catch(() => 0);
    if (count > 0) {
      const text = cleanText(await loc.textContent().catch(() => null));
      if (text) {
        return text;
      }
    }
  }
  return "";
}

async function assertAuthenticated(page: Page): Promise<void> {
  const challenge = await detectChallenge(page);
  if (challenge === "CAPTCHA" || challenge === "OTP") {
    throw new AmazonMcpError(
      "CHALLENGE_REQUIRED",
      `Amazon requires manual ${challenge} verification. Call open_login_browser and complete it in the visible window.`,
      { retryable: false, details: { challenge } },
    );
  }
  if (challenge === "LOGIN") {
    throw new AmazonMcpError(
      "AUTH_REQUIRED",
      "Not signed in to amazon.in. Call open_login_browser to sign in manually.",
      { retryable: false },
    );
  }
}

export class OrdersAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async listOrders(params?: ListOrdersParams): Promise<OrderSummary[]> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const filterParam = normalizeTimeFilter(params?.timeFilter);
      const url = filterParam
        ? `${this.config.baseUrl}/your-orders/orders?timeFilter=${encodeURIComponent(filterParam)}`
        : `${this.config.baseUrl}/your-orders/orders`;

      await safeGoto(page, url);
      await assertAuthenticated(page);

      const maxOrders = Math.min(Math.max(params?.limit ?? 10, 1), 250);
      const maxPages = 25;
      const orders: OrderSummary[] = [];
      const seenOrderIds = new Set<string>();
      const seenUrls = new Set<string>([url]);

      for (let pageIndex = 0; pageIndex < maxPages && orders.length < maxOrders; pageIndex += 1) {
        const cardLocator = await this.resolveOrderCardLocator(page);
        if (!cardLocator) {
          break;
        }

        const totalCards = await cardLocator.count();
        for (let i = 0; i < totalCards && orders.length < maxOrders; i += 1) {
          const card = cardLocator.nth(i);
          const summary = await this.parseOrderCard(card);
          if (
            summary &&
            !seenOrderIds.has(summary.orderId) &&
            matchesStatusFilter(summary.status, params?.statusFilter)
          ) {
            seenOrderIds.add(summary.orderId);
            orders.push(summary);
          }
        }

        if (orders.length >= maxOrders) {
          break;
        }

        const nextUrl = await this.resolveNextPageUrl(page);
        if (!nextUrl || seenUrls.has(nextUrl)) {
          break;
        }
        seenUrls.add(nextUrl);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await safeGoto(page, nextUrl);
        await assertAuthenticated(page);
      }

      return orders;
    });
  }

  async getOrderDetails(orderId: string): Promise<OrderDetails> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const url = `${this.config.baseUrl}/gp/your-account/order-details?orderID=${encodeURIComponent(orderId)}`;
      await safeGoto(page, url);
      await assertAuthenticated(page);

      const items = await this.parseLineItems(page);
      const totalText = await readFirstInScope(page, SELECTORS.orders.orderTotal);
      const summaryFallbackText = await readFirstInScope(page, [
        "#od-subtotals",
        ".order-summary",
        ".od-order-summary",
      ]);
      const dateText = extractOrderDateFromText(
        await readFirstInScope(page, SELECTORS.orders.orderDate),
      );
      const statusText = redactPii(
        (await readFirstInScope(page, SELECTORS.orders.orderStatus)) || "Unknown",
      );
      const deliveryEstimate =
        redactPii(await readFirstInScope(page, SELECTORS.orders.deliveryEstimate)) || undefined;

      const trackingMilestones: string[] = [];
      for (const selector of SELECTORS.orders.trackingMilestone) {
        const loc = page.locator(selector);
        const count = await loc.count().catch(() => 0);
        if (count > 0) {
          for (let i = 0; i < count; i += 1) {
            const text = redactPii(cleanText(await loc.nth(i).textContent().catch(() => null)));
            if (text && !trackingMilestones.includes(text)) {
              trackingMilestones.push(text);
            }
          }
          if (trackingMilestones.length > 0) {
            break;
          }
        }
      }

      return {
        orderId,
        orderDate: dateText || "Unknown",
        totalInr: parseInrPrice(totalText) ?? extractOrderTotalFromText(summaryFallbackText),
        status: statusText,
        deliveryEstimate,
        items,
        trackingMilestones,
      };
    });
  }

  private async resolveOrderCardLocator(page: Page): Promise<Locator | null> {
    for (const selector of SELECTORS.orders.orderCard) {
      const loc = page.locator(selector);
      const count = await loc.count().catch(() => 0);
      if (count > 0) {
        return loc;
      }
    }
    return null;
  }

  private async resolveNextPageUrl(page: Page): Promise<string | null> {
    for (const selector of SELECTORS.orders.nextPage) {
      const link = page.locator(selector).first();
      const count = await link.count().catch(() => 0);
      if (count > 0) {
        const href = await link.getAttribute("href").catch(() => null);
        if (href) {
          return new URL(href, this.config.baseUrl).toString();
        }
      }
    }
    return null;
  }

  private async parseOrderCard(card: Locator): Promise<OrderSummary | null> {
    const rawOrderId = await readFirstInScope(card, SELECTORS.orders.orderId);
    const orderIdMatch = rawOrderId.match(/\b\d{3}-\d{7}-\d{7}\b/);
    const orderId = orderIdMatch ? orderIdMatch[0] : rawOrderId;
    if (!orderId) {
      return null;
    }

    const headerText = await readFirstInScope(card, SELECTORS.orders.orderHeader);
    const rawDate = await readFirstInScope(card, SELECTORS.orders.orderDate);
    const orderDate =
      extractOrderDateFromText(rawDate) || extractOrderDateFromText(headerText) || "Unknown";

    const totalText = await readFirstInScope(card, SELECTORS.orders.orderTotal);
    const totalInr = parseInrPrice(totalText) ?? extractOrderTotalFromText(headerText);

    const status = redactPii((await readFirstInScope(card, SELECTORS.orders.orderStatus)) || "Unknown");
    const deliveryEstimate =
      redactPii(await readFirstInScope(card, SELECTORS.orders.deliveryEstimate)) || undefined;
    const items = await this.parseLineItems(card);

    return {
      orderId,
      orderDate,
      totalInr,
      status,
      deliveryEstimate,
      items,
    };
  }

  private async parseLineItems(scope: Page | Locator): Promise<OrderLineItem[]> {
    const items: OrderLineItem[] = [];
    for (const selector of SELECTORS.orders.itemLink) {
      const links = scope.locator(selector);
      const count = await links.count().catch(() => 0);
      if (count > 0) {
        for (let i = 0; i < count; i += 1) {
          const link = links.nth(i);
          const title = cleanText(await link.textContent().catch(() => null));
          const href = (await link.getAttribute("href").catch(() => null)) ?? "";
          if (!title) {
            continue;
          }
          const asin = extractAsin(href) ?? undefined;
          items.push({
            title,
            asin,
            quantity: 1,
          });
        }
        break;
      }
    }
    return items;
  }
}
