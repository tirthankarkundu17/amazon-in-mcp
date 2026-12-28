import type { Page } from "playwright";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import { safeGoto } from "../browser/navigation.js";
import type { AppConfig } from "../config.js";
import type { ProductDetails, ProductVariant } from "../domain/types.js";
import { AmazonMcpError } from "../errors.js";
import { detectChallenge } from "./challengeDetector.js";
import { cleanText, extractAsin, parseInrPrice, parseRating, parseReviewCount } from "./parserUtils.js";
import { SELECTORS } from "./selectors.js";

async function readFirstOnPage(page: Page, selectors: readonly string[]): Promise<string> {
  for (const selector of selectors) {
    const loc = page.locator(selector).first();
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

async function hasAnyOnPage(page: Page, selectors: readonly string[]): Promise<boolean> {
  for (const selector of selectors) {
    const count = await page.locator(selector).count().catch(() => 0);
    if (count > 0) {
      return true;
    }
  }
  return false;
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

export class ProductAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async getProductDetails(asinOrUrl: string): Promise<ProductDetails> {
    const asin = extractAsin(asinOrUrl);
    if (!asin) {
      throw new Error("Could not extract a valid 10-character Amazon ASIN from input.");
    }

    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const url = `${this.config.baseUrl}/dp/${asin}`;
      await safeGoto(page, url);
      await assertNoBlockingChallenge(page);

      const title = await readFirstOnPage(page, SELECTORS.product.title);
      if (!title) {
        throw new AmazonMcpError("SELECTOR_NOT_FOUND", `Product details not found for ASIN ${asin}.`, {
          retryable: false,
          details: { asin, url },
        });
      }

      const priceText = await readFirstOnPage(page, SELECTORS.product.price);
      const mrpText = await readFirstOnPage(page, SELECTORS.product.mrpPrice);
      const brand = (await readFirstOnPage(page, SELECTORS.product.brand)) || undefined;
      const seller = (await readFirstOnPage(page, SELECTORS.product.seller)) || undefined;
      const availability = (await readFirstOnPage(page, SELECTORS.product.availability)) || "Unknown";
      const ratingText = await readFirstOnPage(page, SELECTORS.product.rating);
      const reviewText = await readFirstOnPage(page, SELECTORS.product.reviewCount);
      const deliveryText = (await readFirstOnPage(page, SELECTORS.product.deliveryText)) || undefined;
      const deliveryPincode = (await readFirstOnPage(page, SELECTORS.location.locationText)) || undefined;
      const isPrime = await hasAnyOnPage(page, SELECTORS.product.primeBadge);

      const bullets = await this.parseBullets(page);
      const variants = await this.parseVariants(page);

      return {
        asin,
        title,
        url,
        priceInr: parseInrPrice(priceText),
        mrpInr: parseInrPrice(mrpText),
        rating: parseRating(ratingText),
        reviewCount: parseReviewCount(reviewText),
        isPrime,
        deliveryText,
        brand,
        seller,
        availability,
        bullets,
        variants,
        deliveryPincode,
      };
    });
  }

  async setDeliveryPincode(pincode: string): Promise<{ pincode: string; locationLabel: string }> {
    const trimmed = pincode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      throw new Error("Pincode must be a 6-digit Indian pincode.");
    }

    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const currentUrl = page.url();
      if (!currentUrl.startsWith(this.config.baseUrl)) {
        await safeGoto(page, this.config.baseUrl);
      }
      await assertNoBlockingChallenge(page);

      const trigger = page.locator(SELECTORS.location.globalTrigger[0]).first();
      await trigger.waitFor({ timeout: 10_000 });
      await trigger.click();

      const input = page.locator(SELECTORS.location.pincodeInput[0]).first();
      await input.waitFor({ timeout: 10_000 });
      await input.fill(trimmed);

      for (const applySelector of SELECTORS.location.pincodeApply) {
        const btn = page.locator(applySelector).first();
        if ((await btn.count().catch(() => 0)) > 0) {
          await btn.click();
          break;
        }
      }

      // Amazon sometimes shows a confirmation step after applying the pincode.
      await page.waitForTimeout(800);
      for (const closeSelector of SELECTORS.location.confirmClose) {
        const closeBtn = page.locator(closeSelector).first();
        if ((await closeBtn.isVisible().catch(() => false))) {
          await closeBtn.click().catch(() => null);
          break;
        }
      }

      await page.waitForLoadState("domcontentloaded").catch(() => null);
      await page.waitForTimeout(600);

      const locationLabel =
        (await readFirstOnPage(page, SELECTORS.location.locationText)) || trimmed;

      return {
        pincode: trimmed,
        locationLabel,
      };
    });
  }

  private async parseBullets(page: Page): Promise<string[]> {
    const bullets: string[] = [];
    const loc = page.locator(SELECTORS.product.bullets[0]);
    const count = await loc.count().catch(() => 0);
    for (let i = 0; i < count; i += 1) {
      const text = cleanText(await loc.nth(i).textContent().catch(() => null));
      if (text) {
        bullets.push(text);
      }
    }
    return bullets;
  }

  private async parseVariants(page: Page): Promise<ProductVariant[]> {
    const variants: ProductVariant[] = [];
    const seen = new Set<string>();

    for (const selector of SELECTORS.product.variantRow) {
      const rows = page.locator(selector);
      const count = await rows.count().catch(() => 0);
      if (count === 0) {
        continue;
      }

      for (let i = 0; i < count; i += 1) {
        const row = rows.nth(i);
        const rawTitle = cleanText(await row.getAttribute("title").catch(() => null));
        const rawInner = cleanText(await row.innerText().catch(() => null));
        const label = rawTitle.replace(/^Click to select\s+/i, "").trim() || rawInner;
        if (!label || seen.has(label)) {
          continue;
        }
        seen.add(label);

        const rawAsin =
          (await row.getAttribute("data-defaultasin").catch(() => null)) ??
          (await row.getAttribute("data-asin").catch(() => null)) ??
          "";
        const asin = extractAsin(rawAsin) ?? undefined;
        const className = (await row.getAttribute("class").catch(() => null)) ?? "";
        const selected = /swatchSelect|selected/i.test(className);
        const available = !/swatchUnavailable|unavailable/i.test(className);

        variants.push({
          label,
          asin,
          selected,
          available,
        });
      }
      if (variants.length > 0) {
        break;
      }
    }

    return variants;
  }
}
