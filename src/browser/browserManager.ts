import fs from "node:fs/promises";
import { chromium, type BrowserContext, type Page } from "playwright";
import type { AppConfig } from "../config.js";
import { logger } from "../logger.js";

export class BrowserManager {
  private context: BrowserContext | null = null;
  private currentHeadless: boolean | null = null;

  constructor(private readonly config: AppConfig) {}

  async getPage(options?: { headed?: boolean }): Promise<Page> {
    const desiredHeadless = options?.headed ? false : this.config.headless;

    if (this.context && this.currentHeadless !== desiredHeadless) {
      logger.info("Relaunching browser context to switch visibility mode", {
        fromHeadless: this.currentHeadless,
        toHeadless: desiredHeadless,
      });
      await this.close();
    }

    if (!this.context) {
      await fs.mkdir(this.config.profileDir, { recursive: true });
      logger.info("Launching persistent Chromium context", {
        profileDir: this.config.profileDir,
        headless: desiredHeadless,
      });
      this.context = await chromium.launchPersistentContext(this.config.profileDir, {
        headless: desiredHeadless,
        viewport: { width: 1366, height: 860 },
        locale: "en-IN",
        timezoneId: "Asia/Kolkata",
      });
      this.currentHeadless = desiredHeadless;
      this.context.on("close", () => {
        this.context = null;
        this.currentHeadless = null;
      });
    }

    const pages = this.context.pages();
    const existing = pages.find((p) => !p.isClosed());
    if (existing) {
      return existing;
    }
    return await this.context.newPage();
  }

  async bringToFront(): Promise<Page> {
    const previousUrl = this.context?.pages().find((p) => !p.isClosed())?.url();
    const page = await this.getPage({ headed: true });
    if (previousUrl && previousUrl.startsWith("http") && page.url() === "about:blank") {
      await page.goto(previousUrl, { waitUntil: "domcontentloaded" }).catch(() => null);
    }
    await page.bringToFront();
    return page;
  }

  async close(): Promise<void> {
    if (this.context) {
      try {
        await this.context.close();
      } catch (err) {
        logger.warn("Error closing browser context", {
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        this.context = null;
        this.currentHeadless = null;
      }
    }
  }
}
