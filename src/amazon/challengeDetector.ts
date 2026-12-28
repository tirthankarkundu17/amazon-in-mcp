import type { Page } from "playwright";
import { notImplemented } from "../errors.js";

export type ChallengeKind = "NONE" | "LOGIN" | "OTP" | "CAPTCHA" | "PAYMENT_3DS";

export async function detectChallenge(_page: Page): Promise<ChallengeKind> {
  // TODO(PR): Inspect page URL and DOM against SELECTORS.auth to detect login/OTP/CAPTCHA.
  notImplemented("detectChallenge");
}
