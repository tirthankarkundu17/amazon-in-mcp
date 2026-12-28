import type { Locator, Page } from "playwright";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import { safeGoto } from "../browser/navigation.js";
import type { AppConfig } from "../config.js";
import { computeSnapshotHash } from "../domain/checkoutIntentStore.js";
import { assertWithinSpendCap, redactPii } from "../domain/safetyPolicy.js";
import type { CheckoutSnapshot, OrderConfirmationResult } from "../domain/types.js";
import { AmazonMcpError } from "../errors.js";
import { detectChallenge } from "./challengeDetector.js";
import { cleanText, extractAsin, extractOrderTotalFromText, parseInrPrice } from "./parserUtils.js";
import { SELECTORS } from "./selectors.js";

export interface PrepareOrderParams {
  buyNowAsin?: string;
  quantity?: number;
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

export class CheckoutAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async scrapeCheckoutSnapshot(params?: PrepareOrderParams): Promise<CheckoutSnapshot> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();

      if (params?.buyNowAsin) {
        const asin = extractAsin(params.buyNowAsin);
        if (!asin) {
          throw new Error("Invalid 10-character Amazon ASIN for buyNowAsin.");
        }
        const qty = params.quantity ?? 1;
        if (!Number.isInteger(qty) || qty < 1 || qty > this.config.maxItemQuantity) {
          throw new Error(`Quantity must be an integer between 1 and ${this.config.maxItemQuantity}.`);
        }

        await safeGoto(page, `${this.config.baseUrl}/dp/${asin}`);
        await assertAuthenticated(page);

        if (qty > 1) {
          for (const qtySelector of SELECTORS.cart.productQuantitySelect) {
            const selectLoc = page.locator(qtySelector).first();
            if ((await selectLoc.isVisible().catch(() => false))) {
              await selectLoc.selectOption(String(qty)).catch(() => null);
              break;
            }
          }
        }

        const buyNowBtn = page.locator(SELECTORS.checkout.buyNowButton[0]).first();
        if ((await buyNowBtn.count().catch(() => 0)) === 0) {
          throw new AmazonMcpError(
            "SELECTOR_NOT_FOUND",
            `Buy Now button not found for ASIN ${asin}.`,
            { retryable: false, details: { asin } },
          );
        }
        await buyNowBtn.click();
      } else {
        await safeGoto(page, `${this.config.baseUrl}/gp/cart/view.html?ref_=nav_cart`);
        await assertAuthenticated(page);

        const proceedBtn = page.locator(SELECTORS.cart.proceedToCheckout[0]).first();
        if ((await proceedBtn.count().catch(() => 0)) === 0) {
          throw new AmazonMcpError(
            "SELECTOR_NOT_FOUND",
            "Proceed to Checkout button not found. Ensure your cart is not empty.",
            { retryable: false },
          );
        }
        await proceedBtn.click();
      }

      await page.waitForLoadState("domcontentloaded").catch(() => null);

      // Amazon.in sometimes inserts a /checkout/byg ("Before You Go") upsell interstitial.
      if (/\/checkout\/byg/i.test(page.url())) {
        let skippedByg = false;
        for (const skipSel of SELECTORS.checkout.bygSkipButton) {
          const skipBtn = page.locator(skipSel).first();
          if ((await skipBtn.isVisible().catch(() => false))) {
            await skipBtn.click();
            await page.waitForLoadState("domcontentloaded").catch(() => null);
            skippedByg = true;
            break;
          }
        }
        if (!skippedByg || /\/checkout\/byg/i.test(page.url())) {
          const tangoIngress = new URL(page.url()).searchParams.get("tangoIngressUrl");
          if (tangoIngress) {
            await safeGoto(page, new URL(tangoIngress, this.config.baseUrl).toString());
          }
        }
      }

      const summaryWaitSelector = [
        ...SELECTORS.checkout.grandTotal,
        ...SELECTORS.checkout.subtotalsTable,
      ].join(", ");
      await page.locator(summaryWaitSelector).first().waitFor({ timeout: 10_000 }).catch(() => null);
      await assertAuthenticated(page);

      return this.extractCheckoutSnapshotFromPage(page);
    });
  }

  async submitOrHandoffOrder(expectedSnapshotHash: string): Promise<OrderConfirmationResult> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      const currentUrl = page.url();
      if (!/\/(?:checkout|gp\/buy|spc)/i.test(currentUrl)) {
        throw new AmazonMcpError(
          "CHECKOUT_DRIFT",
          "Browser is no longer on the Amazon checkout page. Please run prepare_order again.",
          { retryable: false, details: { currentUrl } },
        );
      }

      await assertAuthenticated(page);

      // Re-scrape live checkout state and verify SHA-256 hash matches prepare_order.
      const liveSnapshot = await this.extractCheckoutSnapshotFromPage(page);
      const liveHash = computeSnapshotHash(liveSnapshot);
      if (liveHash !== expectedSnapshotHash) {
        throw new AmazonMcpError(
          "CHECKOUT_DRIFT",
          "Checkout details (price, items, seller, address, or payment) changed since prepare_order.",
          {
            retryable: false,
            details: {
              expectedSnapshotHash,
              liveHash,
              liveGrandTotalInr: liveSnapshot.grandTotalInr,
            },
          },
        );
      }

      assertWithinSpendCap(liveSnapshot.grandTotalInr, this.config.maxOrderAmountInr);

      if (this.config.checkoutMode === "token_and_browser_handoff") {
        await this.browser.bringToFront();
        return {
          intentId: "",
          state: "HUMAN_PAYMENT_REQUIRED",
          totalChargedInr: liveSnapshot.grandTotalInr,
          deliveryEstimate: liveSnapshot.deliveryEstimate,
          message:
            "Checkout snapshot verified with zero drift. Visible Chrome window opened for final human review and payment/OTP confirmation.",
        };
      }

      // token_confirmed_submit mode: click Place Order and detect confirmation or RBI 2FA/UPI/OTP.
      let clicked = false;
      for (const selector of SELECTORS.checkout.placeOrderButton) {
        const btn = page.locator(selector).first();
        if ((await btn.isVisible().catch(() => false))) {
          await btn.click();
          clicked = true;
          break;
        }
      }

      if (!clicked) {
        throw new AmazonMcpError(
          "SELECTOR_NOT_FOUND",
          "Place Order button not found on checkout page.",
          { retryable: false },
        );
      }

      await page.waitForLoadState("domcontentloaded").catch(() => null);
      await page.waitForTimeout(2000);

      const postUrl = page.url();
      const postChallenge = await detectChallenge(page);
      if (
        postChallenge === "OTP" ||
        postChallenge === "CAPTCHA" ||
        /\/(?:ap\/|pay|3ds|acs|upi)/i.test(postUrl)
      ) {
        await this.browser.bringToFront();
        return {
          intentId: "",
          state: "HUMAN_PAYMENT_REQUIRED",
          totalChargedInr: liveSnapshot.grandTotalInr,
          deliveryEstimate: liveSnapshot.deliveryEstimate,
          message:
            "Payment/bank 2FA (OTP/UPI/3DS) verification required. Complete it in the visible Chrome window.",
        };
      }

      const bodyText = cleanText(await page.locator("body").textContent().catch(() => null));
      const orderIdMatch = bodyText.match(/\b\d{3}-\d{7}-\d{7}\b/);
      if (orderIdMatch && /thank you|order placed|order confirmed/i.test(bodyText)) {
        return {
          intentId: "",
          state: "PLACED",
          orderId: orderIdMatch[0],
          totalChargedInr: liveSnapshot.grandTotalInr,
          deliveryEstimate: liveSnapshot.deliveryEstimate,
          message: `Order ${orderIdMatch[0]} placed successfully.`,
        };
      }

      return {
        intentId: "",
        state: "UNCERTAIN",
        totalChargedInr: liveSnapshot.grandTotalInr,
        message:
          "Order submission was triggered, but confirmation could not be verified automatically. Check list_orders before retrying.",
      };
    });
  }

  async leaveCheckout(): Promise<void> {
    await this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      await safeGoto(page, `${this.config.baseUrl}/gp/cart/view.html?ref_=nav_cart`);
    });
  }

  private async extractCheckoutSnapshotFromPage(page: Page): Promise<CheckoutSnapshot> {
    const grandTotalText = await readFirstInScope(page, SELECTORS.checkout.grandTotal);
    const subtotalsText = await readFirstInScope(page, SELECTORS.checkout.subtotalsTable);
    const grandTotalInr =
      parseInrPrice(grandTotalText) ?? extractOrderTotalFromText(subtotalsText);
    if (grandTotalInr === null) {
      throw new AmazonMcpError(
        "SELECTOR_NOT_FOUND",
        "Could not read checkout grand total from Amazon checkout page.",
        { retryable: false, details: { url: page.url() } },
      );
    }
    const deliveryMatch = subtotalsText.match(/(?:delivery|shipping)[^₹\d]*(?:₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i);
    const discountMatch = subtotalsText.match(/(?:promotion|discount|coupon)[^₹\d-]*-?(?:₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i);
    const deliveryFeeInr = deliveryMatch ? (parseInrPrice(deliveryMatch[1]) ?? 0) : 0;
    const discountInr = discountMatch ? (parseInrPrice(discountMatch[1]) ?? 0) : 0;

    const shippingAddressLabel =
      redactPii(await readFirstInScope(page, SELECTORS.checkout.shippingAddress)) || "Unknown";
    const paymentMethodLabel =
      redactPii(await readFirstInScope(page, SELECTORS.checkout.paymentMethod)) || "Unknown";
    const deliveryEstimate =
      redactPii(await readFirstInScope(page, SELECTORS.checkout.deliveryEstimate)) || undefined;

    const items: CheckoutSnapshot["items"] = [];
    for (const rowSelector of SELECTORS.checkout.itemRow) {
      const rows = page.locator(rowSelector);
      const count = await rows.count().catch(() => 0);
      if (count === 0) {
        continue;
      }

      for (let i = 0; i < count; i += 1) {
        const row = rows.nth(i);
        const title = await readFirstInScope(row, SELECTORS.checkout.itemTitle);
        if (!title) {
          continue;
        }
        const linkHref =
          (await row.locator("a[href*='/dp/']").first().getAttribute("href").catch(() => null)) ?? "";
        const rawAsin = (await row.getAttribute("data-asin").catch(() => null)) ?? linkHref;
        const asin = extractAsin(rawAsin) ?? "UNKNOWN";
        const priceText = await readFirstInScope(row, SELECTORS.checkout.itemPrice);
        const sellerText = (await readFirstInScope(row, SELECTORS.checkout.itemSeller)) || undefined;
        const qtyText = await readFirstInScope(row, SELECTORS.checkout.itemQuantity);
        const qtyMatch = qtyText.match(/\d+/);
        const qty = qtyMatch ? Number.parseInt(qtyMatch[0], 10) : 1;

        items.push({
          asin,
          title,
          seller: sellerText,
          qty,
          unitPriceInr: parseInrPrice(priceText) ?? 0,
        });
      }

      if (items.length > 0) {
        break;
      }
    }

    return {
      items,
      shippingAddressLabel,
      paymentMethodLabel,
      deliveryFeeInr,
      discountInr,
      grandTotalInr,
      deliveryEstimate,
    };
  }
}
