import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ProductAdapter } from "../amazon/productAdapter.js";
import type { SearchAdapter } from "../amazon/searchAdapter.js";
import { formatToolError, jsonResult } from "./toolHelpers.js";

export function registerCatalogTools(
  server: McpServer,
  searchAdapter: SearchAdapter,
  productAdapter: ProductAdapter,
): void {
  server.registerTool(
    "search_products",
    {
      description: "Search amazon.in for products with optional INR price range, Prime filter, and sorting.",
      inputSchema: {
        query: z.string().min(1).describe("Search keywords"),
        minPriceInr: z.number().nonnegative().optional().describe("Minimum price in INR"),
        maxPriceInr: z.number().positive().optional().describe("Maximum price in INR"),
        primeOnly: z.boolean().optional().describe("Filter for Prime-eligible items"),
        sort: z.enum(["relevance", "price_asc", "price_desc", "rating", "newest"]).optional(),
        page: z.number().int().min(1).max(10).optional().describe("1-based search result page"),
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
        const results = await searchAdapter.searchProducts(args);
        return jsonResult(results);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "get_product_details",
    {
      description: "Fetch detailed product info (price, seller, variants, bullets, delivery ETA) by ASIN or amazon.in URL.",
      inputSchema: {
        asinOrUrl: z.string().min(1).describe("Amazon ASIN or full amazon.in product URL"),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ asinOrUrl }) => {
      try {
        const details = await productAdapter.getProductDetails(asinOrUrl);
        return jsonResult(details);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    "set_delivery_pincode",
    {
      description: "Update the active 6-digit Indian delivery pincode on amazon.in for accurate stock and ETA checks.",
      inputSchema: {
        pincode: z.string().regex(/^\d{6}$/, "Must be a 6-digit Indian pincode"),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ pincode }) => {
      try {
        const res = await productAdapter.setDeliveryPincode(pincode);
        return jsonResult(res);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
