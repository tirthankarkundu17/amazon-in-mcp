#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AuthAdapter } from "./amazon/authAdapter.js";
import { CartAdapter } from "./amazon/cartAdapter.js";
import { CheckoutAdapter } from "./amazon/checkoutAdapter.js";
import { OrdersAdapter } from "./amazon/ordersAdapter.js";
import { ProductAdapter } from "./amazon/productAdapter.js";
import { SearchAdapter } from "./amazon/searchAdapter.js";
import { ActionQueue } from "./browser/actionQueue.js";
import { BrowserManager } from "./browser/browserManager.js";
import { loadConfig } from "./config.js";
import { CheckoutIntentStore } from "./domain/checkoutIntentStore.js";
import { logger } from "./logger.js";
import { AuditLog } from "./storage/auditLog.js";
import { registerCartTools } from "./tools/cartTools.js";
import { registerCatalogTools } from "./tools/catalogTools.js";
import { registerCheckoutTools } from "./tools/checkoutTools.js";
import { registerOrderTools } from "./tools/orderTools.js";
import { registerSessionTools } from "./tools/sessionTools.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const browserManager = new BrowserManager(config);
  const actionQueue = new ActionQueue(config.minActionDelayMs, config.maxActionDelayMs);
  const intentStore = new CheckoutIntentStore(config.checkoutIntentTtlSeconds);
  const auditLog = new AuditLog(config.auditLogPath, config.auditLogEnabled);

  const authAdapter = new AuthAdapter(config, browserManager, actionQueue);
  const searchAdapter = new SearchAdapter(config, browserManager, actionQueue);
  const productAdapter = new ProductAdapter(config, browserManager, actionQueue);
  const ordersAdapter = new OrdersAdapter(config, browserManager, actionQueue);
  const cartAdapter = new CartAdapter(config, browserManager, actionQueue);
  const checkoutAdapter = new CheckoutAdapter(config, browserManager, actionQueue);

  const server = new McpServer({
    name: "amazon-in-mcp",
    version: "0.1.0",
  });

  registerSessionTools(server, authAdapter);
  registerCatalogTools(server, searchAdapter, productAdapter);
  registerOrderTools(server, ordersAdapter);
  registerCartTools(server, cartAdapter, config);
  registerCheckoutTools(server, checkoutAdapter, intentStore, auditLog, config);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("amazon-in-mcp server started over stdio");

  const shutdown = async () => {
    logger.info("Shutting down amazon-in-mcp server");
    await browserManager.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  logger.error("Fatal error starting amazon-in-mcp", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
