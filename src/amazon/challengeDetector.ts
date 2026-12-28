import type { Page } from "playwright";
import { SELECTORS } from "./selectors.js";

export type ChallengeKind = "NONE" | "LOGIN" | "OTP" | "CAPTCHA" | "PAYMENT_3DS";

async function hasAnySelector(page: Page, selectors: readonly string[]): Promise<boolean> {
  for (const selector of selectors) {
    const count = await page.locator(selector).count().catch(() => 0);
    if (count > 0) {
      return true;
    }
  }
  return false;
}

export async function detectChallenge(page: Page): Promise<ChallengeKind> {
  const currentUrl = page.url().toLowerCase();

  if (currentUrl.includes("validatecaptcha") || (await hasAnySelector(page, SELECTORS.auth.captchaForm))) {
    return "CAPTCHA";
  }

  if (currentUrl.includes("/ap/mfa") || (await hasAnySelector(page, SELECTORS.auth.otpForm))) {
    return "OTP";
  }

  if (currentUrl.includes("/ap/signin") || (await hasAnySelector(page, SELECTORS.auth.signInForm))) {
    return "LOGIN";
  }

  return "NONE";
}
