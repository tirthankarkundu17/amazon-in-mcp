# amazon-in-mcp

A local-first **Model Context Protocol (MCP)** server for **Amazon India (`amazon.in`)** that lets AI assistants search and inspect products, check orders and tracking updates, manage the shopping cart, and prepare/place orders with mandatory **Human-in-the-Loop (HITL)** approval.

> **Project Status:** Initial TypeScript scaffold and implementation stubs are in place. Adapter implementations will land in follow-up PRs.

## Documentation

- [Project Requirements (`docs/project.MD`)](docs/project.MD)
- [Technical Design Document (`docs/TDD.MD`)](docs/TDD.MD)

## Key Features & Safety Model

- **Local-First Browser Automation:** Uses Playwright with a persistent local Chrome profile stored outside the repository. No third-party servers see your cookies or order history.
- **No Credential Storage:** Never stores Amazon passwords, card numbers, CVVs, or UPI PINs. You sign in once manually via a visible browser window (`open_login_browser`).
- **Challenge Handoff:** Never attempts to bypass CAPTCHAs, OTPs, or 2FA—pauses immediately and prompts you to complete them in the visible browser.
- **Two-Phase HITL Checkout:**
  1. `prepare_order` generates an immutable checkout preview and a short-lived, single-use `checkoutIntentId` bound to a SHA-256 snapshot hash—without placing any order.
  2. `confirm_order` re-verifies the token, spend cap (`maxOrderAmountInr`), and live checkout totals before proceeding, and hands off to the visible browser for final review or RBI-mandated 2FA/UPI/OTP approval.

## MCP Tools

| Category | Tools |
| --- | --- |
| **Session** | `session_status`, `open_login_browser` |
| **Catalog** | `search_products`, `get_product_details`, `set_delivery_pincode` |
| **Orders** | `list_orders`, `get_order_details` |
| **Cart** | `get_cart`, `add_to_cart`, `update_cart_item`, `remove_cart_item` |
| **HITL Checkout** | `prepare_order`, `cancel_checkout_intent`, `confirm_order` |

## Prerequisites

- **Node.js** `>= 22.0.0`
- **Chromium** (installed via Playwright)

## Local Development

```bash
# Install dependencies
npm install

# Install Chromium for Playwright (needed for browser automation)
npx playwright install chromium

# Typecheck, build, and run tests
npm run typecheck
npm run build
npm test
```

On Windows PowerShell with restricted script execution policies, use `npm.cmd` and `npx.cmd`.

## Running the MCP Server

```bash
npm start
```

The server communicates over `stdio` JSON-RPC and writes structured logs exclusively to `stderr`.
