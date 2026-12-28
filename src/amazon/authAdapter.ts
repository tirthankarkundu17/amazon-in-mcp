import type { Page } from "playwright";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import { safeGoto } from "../browser/navigation.js";
import type { AppConfig } from "../config.js";
import type { SessionStatus } from "../domain/types.js";
import { detectChallenge } from "./challengeDetector.js";
import { cleanText } from "./parserUtils.js";
import { SELECTORS } from "./selectors.js";

async function readFirstText(page: Page, selectors: readonly string[]): Promise<string> {
  for (const selector of selectors) {
    const loc = page.locator(selector).first();
    const count = await loc.count().catch(() => 0);
    if (count > 0) {
      const text = await loc.textContent().catch(() => null);
      const cleaned = cleanText(text);
      if (cleaned) {
        return cleaned;
      }
    }
  }
  return "";
}

function parseAccountGreeting(greeting: string): { authenticated: boolean; displayName?: string } {
  if (!greeting || /sign\s*in/i.test(greeting)) {
    return { authenticated: false };
  }
  const stripped = greeting.replace(/^hello,?\s*/i, "").trim();
  return {
    authenticated: true,
    displayName: stripped || undefined,
  };
}

export class AuthAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async getSessionStatus(): Promise<SessionStatus> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.getPage();
      await safeGoto(page, this.config.baseUrl);
      return this.inspectSessionOnPage(page);
    });
  }

  async openLoginBrowser(): Promise<SessionStatus> {
    return this.queue.enqueue(async () => {
      const page = await this.browser.bringToFront();
      await safeGoto(page, `${this.config.baseUrl}/your-orders/orders`);
      const status = await this.inspectSessionOnPage(page);
      if (status.authenticated) {
        return {
          ...status,
          message: "Visible browser opened; you are already signed in to amazon.in.",
        };
      }
      return {
        ...status,
        message:
          "Visible browser opened on amazon.in. Please complete sign-in / 2FA / CAPTCHA manually in the Chrome window, then call session_status to verify.",
      };
    });
  }

  private async inspectSessionOnPage(page: Page): Promise<SessionStatus> {
    const challenge = await detectChallenge(page);
    const activePincode = (await readFirstText(page, SELECTORS.location.locationText)) || undefined;

    if (challenge !== "NONE") {
      return {
        authenticated: false,
        challengeDetected: true,
        activePincode,
        message: `Amazon requires manual action (${challenge}). Call open_login_browser to complete it in the visible browser.`,
      };
    }

    const greeting = await readFirstText(page, SELECTORS.auth.accountName);
    const { authenticated, displayName } = parseAccountGreeting(greeting);

    if (!authenticated) {
      return {
        authenticated: false,
        challengeDetected: false,
        activePincode,
        message: "Not signed in to amazon.in. Call open_login_browser to sign in manually.",
      };
    }

    return {
      authenticated: true,
      displayName,
      activePincode,
      challengeDetected: false,
      message: "Authenticated on amazon.in.",
    };
  }
}
