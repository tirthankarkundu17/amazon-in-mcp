import type { BrowserContext, Page } from "playwright";
import type { AppConfig } from "../config.js";
import { notImplemented } from "../errors.js";

export class BrowserManager {
  private context: BrowserContext | null = null;

  constructor(private readonly config: AppConfig) {}

  async getPage(_options?: { headed?: boolean }): Promise<Page> {
    // TODO(PR): Launch or reuse Playwright persistent context at config.profileDir.
    // Close & relaunch if switching between headless and headed mode is required.
    void this.config;
    void this.context;
    notImplemented("BrowserManager.getPage");
  }

  async bringToFront(): Promise<void> {
    // TODO(PR): Relaunch in headed mode if headless and focus active page for user handoff.
    notImplemented("BrowserManager.bringToFront");
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
  }
}
