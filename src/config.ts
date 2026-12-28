import os from "node:os";
import path from "node:path";

export type CheckoutMode = "token_and_browser_handoff" | "token_confirmed_submit";

export interface AppConfig {
  baseUrl: string;
  headless: boolean;
  minActionDelayMs: number;
  maxActionDelayMs: number;
  maxOrderAmountInr: number;
  maxItemQuantity: number;
  checkoutIntentTtlSeconds: number;
  checkoutMode: CheckoutMode;
  auditLogEnabled: boolean;
  debugCapture: boolean;
  profileDir: string;
  auditLogPath: string;
}

export function getAppDataDir(): string {
  if (process.platform === "win32") {
    return path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "amazon-in-mcp");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "amazon-in-mcp");
  }
  return path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local", "share"), "amazon-in-mcp");
}

export function loadConfig(): AppConfig {
  const appDataDir = getAppDataDir();
  // TODO(PR): Load and merge overrides from <appDataDir>/config.json with Zod validation.
  return {
    baseUrl: "https://www.amazon.in",
    headless: true,
    minActionDelayMs: 1500,
    maxActionDelayMs: 2250,
    maxOrderAmountInr: 5000,
    maxItemQuantity: 5,
    checkoutIntentTtlSeconds: 300,
    checkoutMode: "token_and_browser_handoff",
    auditLogEnabled: true,
    debugCapture: false,
    profileDir: path.join(appDataDir, "chrome-profile"),
    auditLogPath: path.join(appDataDir, "audit.jsonl"),
  };
}
