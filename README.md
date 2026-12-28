# amazon-in-mcp

A local-first **Model Context Protocol (MCP)** server for **Amazon India (`amazon.in`)** that lets AI assistants search and inspect products, check orders and tracking updates, manage the shopping cart, and prepare/place orders with mandatory **Human-in-the-Loop (HITL)** approval.

> **Project Status:** Working local MCP server for `amazon.in` with session management, catalog search, order history pagination & totals, cart management, and two-phase HITL checkout.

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

## How to Use the MCP

### 1. Build the Server

Make sure you have built `dist/index.js` and installed Playwright's Chromium browser:

```bash
npm install
npx playwright install chromium
npm run build
```

### 2. Add to Your MCP Client Configuration

Add `amazon-in` to your MCP client's server configuration (for example, `mcp_config.json` or `claude_desktop_config.json`), replacing `/path/to/amazon-in-mcp` with the path where you cloned this repository:

```json
{
  "mcpServers": {
    "amazon-in": {
      "command": "node",
      "args": ["/path/to/amazon-in-mcp/dist/index.js"]
    }
  }
}
```

On Windows, use a path like `C:\\path\\to\\amazon-in-mcp\\dist\\index.js`. Restart or reconnect the MCP server in your client after saving (and after any `npm run build`).

### 3. Sign In to Amazon.in

1. Call `session_status` to check if your local browser profile is already signed in.
2. If not authenticated, call `open_login_browser` to launch a visible Chrome window on `amazon.in`.
3. Sign in manually (including any password, OTP, 2FA, or CAPTCHA).
4. Call `session_status` again to confirm `authenticated: true` and check your active delivery pincode.

Your session cookies are stored locally in a persistent Chromium profile outside the repository (`%LOCALAPPDATA%\amazon-in-mcp` on Windows, `~/Library/Application Support/amazon-in-mcp` on macOS, or `~/.local/share/amazon-in-mcp` on Linux).

### 4. Common Workflows

- **Set delivery location:** Call `set_delivery_pincode` with a 6-digit Indian pincode for accurate stock and delivery ETAs.
- **Browse & compare products:** Use `search_products` and `get_product_details` (accepts an ASIN or `amazon.in` URL).
- **Check order history:** Use `list_orders` (supports `timeFilter` such as `last30`, `months3`, `year-2026`, `limit` up to `250`, and `statusFilter`) and `get_order_details` for tracking milestones.
- **Manage cart:** Use `get_cart`, `add_to_cart`, `update_cart_item`, and `remove_cart_item`.
- **Two-phase HITL checkout:** Call `prepare_order` to generate a checkout preview and `checkoutIntentId`, review the total, then pass the token to `confirm_order` (or `cancel_checkout_intent` to abort).
