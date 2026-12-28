import type { Locator, Page } from "playwright";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import { safeGoto } from "../browser/navigation.js";
import type { AppConfig } from "../config.js";
import type { ProductSummary } from "../domain/types.js";
import { AmazonMcpError } from "../errors.js";
import { detectChallenge } from "./challengeDetector.js";
import { cleanText, extractAsin, parseInrPrice, parseRating, parseReviewCount } from "./parserUtils.js";
import { SELECTORS } from "./selectors.js";

export interface SearchProductsParams {
  query: string;
  minPriceInr?: number;
  maxPriceInr?: number;
  primeOnly?: boolean;
  sort?: "relevance" | "price_asc" | "price_desc" | "rating" | "newest";
  page?: number;
}

const SORT_PARAM_MAP: Record<NonNullable<SearchProductsParams["sort"]>, string | undefined> = {
  relevance: undefined,
  price_asc: "price-asc-rank",
  price_desc: "price-desc-rank",
  rating: "review-rank",
  newest: "date-desc-rank",
};

export function buildSearchUrl(baseUrl: string, params: SearchProductsParams): string {
  const url = new URL("/s", baseUrl);
  url.searchParams.set("k", params.query.trim());

  if (params.page && params.page > 1) {
    url.searchParams.set("page", String(params.page));
  }

  const sortCode = params.sort ? SORT_PARAM_MAP[params.sort] : undefined;
  if (sortCode) {
    url.searchParams.set("s", sortCode);
  }

  const refinements: string[] = [];
  if (params.primeOnly) {
    refinements.push("p_85:10440599031");
  }
  if (params.minPriceInr !== undefined || params.maxPriceInr !== undefined) {
    const minPaise =
      params.minPriceInr !== undefined ? Math.max(0, Math.round(params.minPriceInr * 100)) : "";
    const maxPaise =
      params.maxPriceInr !== undefined ? Math.max(0, Math.round(params.maxPriceInr * 100)) : "";
    refinements.push(`p_36:${minPaise}-${maxPaise}`);
  }
  if (refinements.length > 0) {
    url.searchParams.set("rh", refinements.join(","));
  }

  return url.toString();
}

async function readFirstInCard(card: Locator, selectors: readonly string[]): Promise<string> {
  for (const selector of selectors) {
    const loc = card.locator(selector).first();
    const count = await loc.count().catch(() => 0);
    if (count > 0) {
      const text = cleanText(await loc.textContent().catch(() => null));
      if (text) {
        return text;
      }
      const aria = cleanText(await loc.getAttribute("aria-label").catch(() => null));
      if (aria) {
        return aria;
      }
    }
  }
  return "";
}

async function assertNoBlockingChallenge(page: Page): Promise<void> {
  const challenge = await detectChallenge(page);
  if (challenge === "CAPTCHA" || challenge === "OTP") {
    throw new AmazonMcpError(
      "CHALLENGE_REQUIRED",
      `Amazon requires manual ${challenge} verification. Call open_login_browser and complete it in the visible window.`,
      { retryable: false, details: { challenge } },
    );
  }
}

export class SearchAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async searchProducts(params: SearchProductsParams): Promise<ProductSummary[]> {
    const trimmedQuery = params.query.trim();
    if (!trimmedQuery) {
      throw new Error("Search query must not be empty.");
    }

    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const searchUrl = buildSearchUrl(this.config.baseUrl, { ...params, query: trimmedQuery });
      await safeGoto(page, searchUrl);
      await assertNoBlockingChallenge(page);

      const cardSelector = SELECTORS.search.resultCard[0];
      await page.locator(cardSelector).first().waitFor({ timeout: 5000 }).catch(() => null);

      const cards = page.locator(cardSelector);
      const count = await cards.count();
      const results: ProductSummary[] = [];

      for (let i = 0; i < count; i += 1) {
        const card = cards.nth(i);
        const rawAsin = (await card.getAttribute("data-asin").catch(() => null)) ?? "";
        const asin = extractAsin(rawAsin);
        if (!asin) {
          continue;
        }

        const title = await readFirstInCard(card, SELECTORS.search.title);
        if (!title) {
          continue;
        }

        const href = await this.readFirstHref(card, SELECTORS.search.titleLink);
        const url = href
          ? new URL(href, this.config.baseUrl).toString()
          : `${this.config.baseUrl}/dp/${asin}`;

        const priceText = await readFirstInCard(card, SELECTORS.search.priceWhole);
        const mrpText = await readFirstInCard(card, SELECTORS.search.mrpPrice);
        const ratingText = await readFirstInCard(card, SELECTORS.search.rating);
        const reviewText = await readFirstInCard(card, SELECTORS.search.reviewCount);
        const deliveryText = (await readFirstInCard(card, SELECTORS.search.deliveryText)) || undefined;
        const isPrime = await this.hasAnySelector(card, SELECTORS.search.primeBadge);

        results.push({
          asin,
          title,
          url,
          priceInr: parseInrPrice(priceText),
          mrpInr: parseInrPrice(mrpText),
          rating: parseRating(ratingText),
          reviewCount: parseReviewCount(reviewText),
          isPrime,
          deliveryText,
        });
      }

      return results;
    });
  }

  private async readFirstHref(card: Locator, selectors: readonly string[]): Promise<string> {
    for (const selector of selectors) {
      const loc = card.locator(selector).first();
      const count = await loc.count().catch(() => 0);
      if (count > 0) {
        const href = await loc.getAttribute("href").catch(() => null);
        if (href) {
          return href;
        }
      }
    }
    return "";
  }

  private async hasAnySelector(card: Locator, selectors: readonly string[]): Promise<boolean> {
    for (const selector of selectors) {
      const count = await card.locator(selector).count().catch(() => 0);
      if (count > 0) {
        return true;
      }
    }
    return false;
  }
}
