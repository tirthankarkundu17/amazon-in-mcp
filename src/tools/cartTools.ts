import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CartAdapter } from "../amazon/cartAdapter.js";
import type { AppConfig } from "../config.js";
import { formatToolError, jsonResult } from "./toolHelpers.js";

export function registerCartTools(server: McpServer, cartAdapter: CartAdapter, config: AppConfig): void {
  server.registerTool(
    "get_cart",
    {
      description: "View current amazon.in shopping cart items, quantities, stock warnings, and subtotal.",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async () => {
      try {
        const cart = await cartAdapter.getCart();
        return jsonResult(cart);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "add_to_cart",
    {
      description: "Add a product to the amazon.in cart by ASIN or URL.",
      inputSchema: {
        asinOrUrl: z.string().min(1),
        quantity: z.number().int().min(1).max(config.maxItemQuantity).default(1),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ asinOrUrl, quantity }) => {
      try {
        const cart = await cartAdapter.addToCart(asinOrUrl, quantity);
        return jsonResult(cart);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "update_cart_item",
    {
      description: "Update the quantity of an existing cart item by ASIN (set 0 to remove).",
      inputSchema: {
        asin: z.string().min(10).max(10),
        quantity: z.number().int().min(0).max(config.maxItemQuantity),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ asin, quantity }) => {
      try {
        const cart = await cartAdapter.updateCartItem(asin, quantity);
        return jsonResult(cart);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "remove_cart_item",
    {
      description: "Remove an item from the amazon.in cart by ASIN.",
      inputSchema: {
        asin: z.string().min(10).max(10),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ asin }) => {
      try {
        const cart = await cartAdapter.removeCartItem(asin);
        return jsonResult(cart);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
