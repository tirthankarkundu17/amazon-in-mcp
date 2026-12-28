import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CheckoutAdapter } from "../amazon/checkoutAdapter.js";
import type { AppConfig } from "../config.js";
import type { CheckoutIntentStore } from "../domain/checkoutIntentStore.js";
import { assertWithinSpendCap } from "../domain/safetyPolicy.js";
import { AmazonMcpError } from "../errors.js";
import type { AuditLog } from "../storage/auditLog.js";
import { formatToolError, jsonResult } from "./toolHelpers.js";

export function registerCheckoutTools(
  server: McpServer,
  checkoutAdapter: CheckoutAdapter,
  intentStore: CheckoutIntentStore,
  auditLog: AuditLog,
  config: AppConfig,
): void {
  server.registerTool(
    "prepare_order",
    {
      description:
        "Prepare an amazon.in checkout preview WITHOUT placing the order. Returns exact totals, masked address/payment labels, and a single-use checkoutIntentId.",
      inputSchema: {
        buyNowAsin: z.string().min(10).max(10).optional().describe("Optional ASIN for Buy Now instead of full cart"),
        quantity: z.number().int().min(1).max(config.maxItemQuantity).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const snapshot = await checkoutAdapter.scrapeCheckoutSnapshot(args);
        assertWithinSpendCap(snapshot.grandTotalInr, config.maxOrderAmountInr);
        const intent = intentStore.createIntent(snapshot);
        await auditLog.record({
          tool: "prepare_order",
          action: "intent_created",
          intentId: intent.id,
          totalInr: snapshot.grandTotalInr,
          status: intent.state,
        });
        return jsonResult({
          checkoutIntentId: intent.id,
          expiresAt: new Date(intent.expiresAtMs).toISOString(),
          snapshot: intent.snapshot,
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "cancel_checkout_intent",
    {
      description: "Cancel a pending checkout intent and leave the checkout page.",
      inputSchema: {
        checkoutIntentId: z.string().min(1),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ checkoutIntentId }) => {
      try {
        const cancelled = intentStore.cancelIntent(checkoutIntentId);
        await checkoutAdapter.leaveCheckout();
        await auditLog.record({
          tool: "cancel_checkout_intent",
          action: "intent_cancelled",
          intentId: cancelled.id,
          status: cancelled.state,
        });
        return jsonResult({ checkoutIntentId: cancelled.id, state: cancelled.state });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "confirm_order",
    {
      description:
        "Execute or hand off final order placement for a prepared checkoutIntentId after explicit human confirmation.",
      inputSchema: {
        checkoutIntentId: z.string().min(1),
        userConfirmed: z.literal(true).describe("Must be explicitly true after user reviews the preview"),
        expectedTotalInr: z.number().nonnegative().describe("Must match the grandTotalInr from prepare_order"),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ checkoutIntentId, expectedTotalInr }) => {
      try {
        const intent = intentStore.getIntent(checkoutIntentId);
        if (!intent || intent.state !== "PREPARED") {
          throw new AmazonMcpError("INTENT_INVALID_OR_EXPIRED", "Checkout intent is missing, used, or expired.");
        }
        if (intent.snapshot.grandTotalInr !== expectedTotalInr) {
          throw new AmazonMcpError("CHECKOUT_DRIFT", "expectedTotalInr does not match prepared checkout snapshot.");
        }
        assertWithinSpendCap(intent.snapshot.grandTotalInr, config.maxOrderAmountInr);
        intentStore.transitionState(intent.id, "SUBMITTING");

        let result;
        try {
          result = await checkoutAdapter.submitOrHandoffOrder(intent.snapshotHash);
        } catch (err) {
          if (err instanceof AmazonMcpError && err.code === "CHECKOUT_DRIFT") {
            intentStore.transitionState(intent.id, "ABORTED_MISMATCH");
          } else {
            intentStore.transitionState(intent.id, "UNCERTAIN");
          }
          throw err;
        }

        const finalResult = { ...result, intentId: intent.id };
        if (finalResult.state !== "HUMAN_PAYMENT_REQUIRED" && finalResult.state !== "SUBMITTING") {
          intentStore.transitionState(intent.id, finalResult.state);
        } else if (finalResult.state === "HUMAN_PAYMENT_REQUIRED") {
          intentStore.transitionState(intent.id, "HUMAN_PAYMENT_REQUIRED");
        }

        await auditLog.record({
          tool: "confirm_order",
          action: "order_confirm_attempted",
          intentId: intent.id,
          orderId: finalResult.orderId,
          totalInr: finalResult.totalChargedInr ?? intent.snapshot.grandTotalInr,
          status: finalResult.state,
        });
        return jsonResult(finalResult);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
