import type { Locator, Page } from "playwright";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import { safeGoto } from "../browser/navigation.js";
import type { AppConfig } from "../config.js";
import type { CartItem, CartSummary } from "../domain/types.js";
import { AmazonMcpError } from "../errors.js";
import { detectChallenge } from "./challengeDetector.js";
import { cleanText, extractAsin, parseInrPrice } from "./parserUtils.js";
import { SELECTORS } from "./selectors.js";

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

export function isCartItemInStock(availabilityText: string): boolean {
  if (!availabilityText) {
    return true;
  }
  return !/out of stock|currently unavailable|unavailable/i.test(availabilityText);
}

export function summarizeCartItems(items: CartItem[], subtotalInr: number | null): CartSummary {
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const computedSubtotal =
    subtotalInr ??
    (items.length > 0 && items.every((i) => i.unitPriceInr !== null)
      ? Math.round(items.reduce((sum, i) => sum + (i.unitPriceInr ?? 0) * i.quantity, 0) * 100) / 100
      : null);

  return {
    items,
    totalItems,
    subtotalInr: computedSubtotal,
  };
}

export class CartAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  private get cartUrl(): string {
    return `${this.config.baseUrl}/gp/cart/view.html?ref_=nav_cart`;
  }

  async getCart(): Promise<CartSummary> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      await safeGoto(page, this.cartUrl);
      await assertNoBlockingChallenge(page);
      return this.parseCartPage(page);
    });
  }

  async addToCart(asinOrUrl: string, quantity: number): Promise<CartSummary> {
    const asin = extractAsin(asinOrUrl);
    if (!asin) {
      throw new Error("Could not extract a valid 10-character Amazon ASIN from input.");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > this.config.maxItemQuantity) {
      throw new Error(`Quantity must be an integer between 1 and ${this.config.maxItemQuantity}.`);
    }

    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const productUrl = `${this.config.baseUrl}/dp/${asin}`;
      await safeGoto(page, productUrl);
      await assertNoBlockingChallenge(page);

      const visibleAddBtn = page.locator(`${SELECTORS.product.addToCartButton[0]}:visible`).first();
      const addButton =
        (await visibleAddBtn.count().catch(() => 0)) > 0
          ? visibleAddBtn
          : page.locator(SELECTORS.product.addToCartButton[0]).first();
      if ((await addButton.count().catch(() => 0)) === 0) {
        throw new AmazonMcpError(
          "SELECTOR_NOT_FOUND",
          `Add to Cart button not found for ASIN ${asin}. Item may be unavailable.`,
          { retryable: false, details: { asin, productUrl } },
        );
      }

      if (quantity > 1) {
        for (const qtySelector of SELECTORS.cart.productQuantitySelect) {
          const selectLoc = page.locator(qtySelector).first();
          if ((await selectLoc.isVisible().catch(() => false))) {
            await selectLoc.selectOption(String(quantity)).catch(() => null);
            break;
          }
        }
      }

      await addButton.click();

      // Dismiss optional protection-plan / warranty sheet if Amazon prompts for it.
      await page.waitForTimeout(1000);
      for (const noThanksSel of SELECTORS.cart.warrantyNoThanks) {
        const noThanksBtn = page.locator(noThanksSel).first();
        if ((await noThanksBtn.isVisible().catch(() => false))) {
          await noThanksBtn.click().catch(() => null);
          break;
        }
      }

      // Wait for Amazon's add-to-cart confirmation banner or side-sheet before loading cart.
      const confirmSelector = SELECTORS.cart.addToCartConfirm.join(", ");
      await page.locator(confirmSelector).first().waitFor({ timeout: 5000 }).catch(() => null);
      await page.waitForLoadState("domcontentloaded").catch(() => null);

      await safeGoto(page, this.cartUrl);
      await assertNoBlockingChallenge(page);
      return this.parseCartPage(page);
    });
  }

  async updateCartItem(rawAsin: string, quantity: number): Promise<CartSummary> {
    const asin = extractAsin(rawAsin);
    if (!asin) {
      throw new Error("Invalid 10-character Amazon ASIN.");
    }
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > this.config.maxItemQuantity) {
      throw new Error(`Quantity must be an integer between 0 and ${this.config.maxItemQuantity}.`);
    }

    if (quantity === 0) {
      return this.removeCartItem(asin);
    }

    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      await safeGoto(page, this.cartUrl);
      await assertNoBlockingChallenge(page);

      const row = await this.findCartItemRow(page, asin);
      if (!row) {
        throw new AmazonMcpError("SELECTOR_NOT_FOUND", `Item ${asin} not found in cart.`, {
          retryable: false,
          details: { asin },
        });
      }

      let updated = false;
      for (const selectSelector of SELECTORS.cart.itemQuantitySelect) {
        const selectLoc = row.locator(selectSelector).first();
        if ((await selectLoc.isVisible().catch(() => false))) {
          await selectLoc.selectOption(String(quantity));
          updated = true;
          break;
        }
      }

      if (!updated) {
        let currentQty = await this.readRowQuantity(row);
        const maxSteps = this.config.maxItemQuantity + 2;
        for (let step = 0; step < maxSteps && currentQty !== quantity; step += 1) {
          const btnSelectors =
            currentQty < quantity ? SELECTORS.cart.itemIncrement : SELECTORS.cart.itemDecrement;
          const clicked = await this.clickFirstVisible(row, btnSelectors);
          if (!clicked) {
            break;
          }
          await page.waitForTimeout(700);
          currentQty = await this.readRowQuantity(row);
        }
      }

      await page.waitForTimeout(1000);
      return this.parseCartPage(page);
    });
  }

  async removeCartItem(rawAsin: string): Promise<CartSummary> {
    const asin = extractAsin(rawAsin);
    if (!asin) {
      throw new Error("Invalid 10-character Amazon ASIN.");
    }

    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      await safeGoto(page, this.cartUrl);
      await assertNoBlockingChallenge(page);

      const row = await this.findCartItemRow(page, asin);
      if (!row) {
        throw new AmazonMcpError("SELECTOR_NOT_FOUND", `Item ${asin} not found in cart.`, {
          retryable: false,
          details: { asin },
        });
      }

      const deleted = await this.clickFirstVisible(row, SELECTORS.cart.itemDelete);
      if (!deleted) {
        throw new AmazonMcpError(
          "SELECTOR_NOT_FOUND",
          `Delete button not found for cart item ${asin}.`,
          { retryable: false, details: { asin } },
        );
      }

      await page.waitForTimeout(1000);
      return this.parseCartPage(page);
    });
  }

  private async findCartItemRow(page: Page, asin: string): Promise<Locator | null> {
    for (const rowSelector of SELECTORS.cart.itemRow) {
      const targeted = rowSelector.replace(/\[data-asin\]$/, `[data-asin='${asin}']`);
      const loc = page.locator(targeted).first();
      if ((await loc.count().catch(() => 0)) > 0) {
        return loc;
      }
    }
    return null;
  }

  private async clickFirstVisible(scope: Locator, selectors: readonly string[]): Promise<boolean> {
    for (const selector of selectors) {
      const loc = scope.locator(selector).first();
      if ((await loc.isVisible().catch(() => false))) {
        await loc.click();
        return true;
      }
    }
    return false;
  }

  private async readRowQuantity(row: Locator): Promise<number> {
    const dataQty = await row.getAttribute("data-quantity").catch(() => null);
    if (dataQty && /^\d+$/.test(dataQty.trim())) {
      return Number.parseInt(dataQty.trim(), 10);
    }
    for (const sel of SELECTORS.cart.itemQuantitySelect) {
      const selectLoc = row.locator(sel).first();
      if ((await selectLoc.count().catch(() => 0)) > 0) {
        const val = await selectLoc.inputValue().catch(() => "");
        if (/^\d+$/.test(val.trim())) {
          return Number.parseInt(val.trim(), 10);
        }
      }
    }
    const valText = await readFirstInScope(row, SELECTORS.cart.itemQuantityValue);
    const match = valText.match(/\d+/);
    return match ? Number.parseInt(match[0], 10) : 1;
  }

  private async parseCartPage(page: Page): Promise<CartSummary> {
    const items: CartItem[] = [];
    const seenAsins = new Set<string>();

    for (const rowSelector of SELECTORS.cart.itemRow) {
      const rows = page.locator(rowSelector);
      const count = await rows.count().catch(() => 0);
      if (count === 0) {
        continue;
      }

      for (let i = 0; i < count; i += 1) {
        const row = rows.nth(i);
        const rawAsin = (await row.getAttribute("data-asin").catch(() => null)) ?? "";
        const asin = extractAsin(rawAsin);
        if (!asin || seenAsins.has(asin)) {
          continue;
        }
        seenAsins.add(asin);

        const title = await readFirstInScope(row, SELECTORS.cart.itemTitle);
        if (!title) {
          continue;
        }

        const variant = (await readFirstInScope(row, SELECTORS.cart.itemVariant)) || undefined;
        const priceText = await readFirstInScope(row, SELECTORS.cart.itemPrice);
        const availText = await readFirstInScope(row, SELECTORS.cart.itemAvailability);
        const quantity = await this.readRowQuantity(row);
        if (quantity <= 0) {
          continue;
        }

        items.push({
          asin,
          title,
          variant,
          quantity,
          unitPriceInr: parseInrPrice(priceText),
          inStock: isCartItemInStock(availText),
        });
      }

      if (items.length > 0) {
        break;
      }
    }

    const subtotalText = await readFirstInScope(page, SELECTORS.cart.subtotal);
    return summarizeCartItems(items, parseInrPrice(subtotalText));
  }
}
