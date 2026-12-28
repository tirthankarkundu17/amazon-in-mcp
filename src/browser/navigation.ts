import type { Page } from "playwright";
import { notImplemented } from "../errors.js";

export async function safeGoto(_page: Page, _url: string): Promise<void> {
  // TODO(PR): Navigate with timeout, transient network retry, and ChallengeDetector check.
  notImplemented("safeGoto");
}
