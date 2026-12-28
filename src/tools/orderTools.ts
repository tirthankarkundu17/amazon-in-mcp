import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { OrdersAdapter } from "../amazon/ordersAdapter.js";
import { formatToolError, jsonResult } from "./toolHelpers.js";

export function registerOrderTools(server: McpServer, ordersAdapter: OrdersAdapter): void {
  server.registerTool(
    "list_orders",
    {
      description: "List recent amazon.in orders with status, order ID, date, total INR, and item summaries.",
      inputSchema: {
        timeFilter: z.string().optional().describe("e.g. last30, months3, year-2026"),
        limit: z.number().int().min(1).max(250).optional(),
        statusFilter: z.enum(["all", "open", "delivered", "cancelled"]).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const orders = await ordersAdapter.listOrders(args);
        return jsonResult(orders);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "get_order_details",
    {
      description: "Fetch tracking milestones and line-item details for a specific amazon.in order ID.",
      inputSchema: {
        orderId: z.string().min(5).describe("Amazon order ID (e.g. 404-1234567-1234567)"),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ orderId }) => {
      try {
        const details = await ordersAdapter.getOrderDetails(orderId);
        return jsonResult(details);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
