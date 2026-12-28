import type { AppConfig } from "../config.js";
import type { ActionQueue } from "../browser/actionQueue.js";
import type { BrowserManager } from "../browser/browserManager.js";
import type { SessionStatus } from "../domain/types.js";
import { notImplemented } from "../errors.js";

export class AuthAdapter {
  constructor(
    private readonly config: AppConfig,
    private readonly browser: BrowserManager,
    private readonly queue: ActionQueue,
  ) {}

  async getSessionStatus(): Promise<SessionStatus> {
    // TODO(PR): Navigate to baseUrl via queue, inspect account header & challengeDetector.
    void this.config;
    void this.browser;
    void this.queue;
    notImplemented("AuthAdapter.getSessionStatus");
  }

  async openLoginBrowser(): Promise<SessionStatus> {
    // TODO(PR): Launch headed browser on amazon.in sign-in page for manual user login/2FA.
    notImplemented("AuthAdapter.openLoginBrowser");
  }
}
