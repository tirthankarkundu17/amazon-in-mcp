# Technical Design Document (TDD): Amazon.in MCP Server

## 1. Purpose & Scope

This document defines the architecture, data models, MCP tool surface, Human-in-the-Loop (HITL) checkout state machine, security model, error handling, and testing strategy for the local `amazon.in` MCP server specified in [project.MD](file:///d:/Projects/amazon-in-mcp/project.MD).

## 2. Technology Stack

| Layer | Choice | Rationale |
| --- | --- | --- |
| **Runtime** | Node.js 22+ LTS (TypeScript, ESM) | Mature MCP ecosystem, fast startup, strong typing, straightforward local install. |
| **MCP Framework** | `@modelcontextprotocol/sdk` | Official TypeScript SDK with `stdio` transport, tool annotations, and structured errors. |
| **Schema Validation** | `zod` | Single source of truth for runtime validation and MCP JSON Schema generation. |
| **Browser Automation** | `playwright` (Chromium channel / Chrome) | Reliable DOM control, persistent user data context, visible/headless toggling, clean waits. |
| **Persistence (Local)** | JSON files (or `better-sqlite3` if needed later) | Zero-setup local storage for TTL cache metadata and append-only audit logs under OS app data dir. |
| **Testing** | `vitest` | Fast unit tests for parsers (using sanitized HTML fixtures), HITL state machine, and redaction. |
| **Logging** | Custom structured logger to `stderr` | Never pollutes `stdout`, which carries MCP JSON-RPC frames over `stdio`. |

> **Why Node.js / TypeScript over Python?**
> - **Native Playwright & MCP alignment**: Playwright is built in TypeScript/Node (avoiding Python's extra Node driver subprocess), and `@modelcontextprotocol/sdk` is the reference MCP implementation that receives new protocol features first.
> - **Type & schema safety for HITL**: TypeScript + `zod` provides compile-time typing and runtime JSON Schema generation from one source of truth—ideal for enforcing the two-phase checkout state machine and snapshot verification.
> - **Simpler local MCP distribution**: Most MCP clients integrate smoothly with `node`/`npx` without managing Python virtual environments on Windows.
> - **Clean single-browser concurrency**: Node's event loop maps naturally to the FIFO async mutex guarding the single Playwright browser context.
>
> **Why not PA-API / SP-API?**
> - Amazon's Product Advertising API (PA-API / Creators API) is catalog/affiliate-only and does not expose personal orders, cart, or checkout.
> - Selling Partner API (SP-API) is strictly for sellers/vendors managing their own storefront, not buyers.
> - Therefore, user-owned local browser automation via Playwright is the only viable path for a unified consumer MCP covering search + orders + cart + HITL checkout.

## 3. High-Level Architecture

```mermaid
flowchart TD
    Host["MCP Client / Host (Antigravity, Claude Desktop, etc.)"]
    Server["MCP Server (stdio JSON-RPC)"]
    Guard["HITL Guard & Intent Store (in-memory + TTL)"]
    Audit["Local Audit Log (append-only JSONL)"]
    Cache["TTL Cache (search / product / orders)"]
    Queue["Single-Browser Action Queue (FIFO Mutex)"]
    Browser["Playwright Persistent Context (local Chrome profile)"]
    Amazon["amazon.in"]
    User["User (Visible Browser for Login / OTP / CAPTCHA / Payment)"]

    Host <--> Server
    Server --> Guard
    Server --> Cache
    Server --> Audit
    Server --> Queue
    Queue --> Browser
    Browser <--> Amazon
    User -. "Manual Login / 2FA / UPI / Final Review" .-> Browser
```

### Core Architectural Principles
1. **Single Serialized Browser Context**: All Playwright operations pass through a FIFO mutex (`ActionQueue`). This avoids race conditions, tab collisions, and bursty concurrent requests against `amazon.in`.
2. **Strict Layer Separation**:
   - `tools/` — MCP tool definitions, Zod schemas, tool annotations, response formatting.
   - `domain/` — Business logic, HITL checkout state machine, redaction, spend-cap checks.
   - `amazon/` — Page adapters (`search`, `product`, `orders`, `cart`, `checkout`), centralized selectors, auth/CAPTCHA detector.
   - `browser/` — Playwright lifecycle, persistent profile management, action queue, safe navigation helpers.
   - `storage/` — Local config loader, TTL cache, audit logger.
3. **Never Bypass Challenges**: `ChallengeDetector` checks every navigated page for sign-in forms, OTP/2FA pages, CAPTCHAs, or bot-check interstitials. On detection, the adapter immediately throws `AuthRequiredError` / `ChallengeRequiredError`, switches to or notifies the user to act in the visible window, and aborts the current automated step.
4. **Two-Phase Commit for Orders**: No single tool can go directly from product/cart to order placement.

## 4. Repository Structure

```text
amazon-in-mcp/
├── project.MD
├── TDD.MD
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts                      # Entrypoint: MCP server wiring over stdio
│   ├── config.ts                     # Local non-secret config (profile dir, spend cap, timeouts)
│   ├── logger.ts                     # Structured stderr logger with secret redaction
│   ├── errors.ts                     # Typed domain & MCP error codes
│   ├── browser/
│   │   ├── browserManager.ts         # Persistent context lifecycle (headless/headed switch)
│   │   ├── actionQueue.ts            # FIFO mutex + rate limiter (min delay & jitter)
│   │   └── navigation.ts             # Safe goto, retries for transient network errors only
│   ├── amazon/
│   │   ├── selectors.ts              # Centralized CSS/ARIA selectors + fallback arrays
│   │   ├── challengeDetector.ts      # Detects login, OTP, CAPTCHA, robot-check pages
│   │   ├── parserUtils.ts            # INR price parsing, ASIN extraction, text cleanup
│   │   ├── authAdapter.ts            # Session check & login handoff
│   │   ├── searchAdapter.ts          # Search results parsing & filter URLs
│   │   ├── productAdapter.ts         # PDP parsing & pincode updates
│   │   ├── ordersAdapter.ts          # Order history & tracking detail parsing
│   │   ├── cartAdapter.ts            # Cart read/add/update/remove
│   │   └── checkoutAdapter.ts        # Checkout preview scraping, drift check, submit
│   ├── domain/
│   │   ├── checkoutIntentStore.ts    # Short-lived single-use intent tokens + snapshot hashing
│   │   ├── safetyPolicy.ts           # Spend cap, allowed mode, redaction helpers
│   │   └── types.ts                  # Shared TypeScript interfaces
│   ├── storage/
│   │   ├── ttlCache.ts               # In-memory TTL cache for read operations
│   │   └── auditLog.ts               # Append-only JSONL audit writer
│   └── tools/
│       ├── sessionTools.ts
│       ├── catalogTools.ts
│       ├── orderTools.ts
│       ├── cartTools.ts
│       └── checkoutTools.ts
└── tests/
    ├── fixtures/                     # Sanitized HTML snapshots (no PII)
    ├── parser.test.ts
    ├── checkoutIntentStore.test.ts
    └── safetyPolicy.test.ts
```

## 5. MCP Tool Surface

Every tool sets accurate MCP annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) so clients can prompt users appropriately.

### 5.1 Session Tools
| Tool | Annotations | Purpose |
| --- | --- | --- |
| `session_status` | `readOnly` | Checks whether the persistent browser profile is logged into `amazon.in`, reports active pincode and display name (first name only / masked). |
| `open_login_browser` | `openWorld` | Opens the persistent browser in **visible (headed)** mode on the `amazon.in` sign-in page so the user can manually complete login, 2FA, OTP, or CAPTCHA. |

### 5.2 Catalog Tools
| Tool | Annotations | Purpose |
| --- | --- | --- |
| `search_products` | `readOnly` | Input: `query`, `minPriceInr?`, `maxPriceInr?`, `primeOnly?`, `sort?`, `page?`. Returns normalized list of product summaries (ASIN, title, URL, price, MRP, rating, reviewCount, prime, deliveryText). |
| `get_product_details` | `readOnly` | Input: `asinOrUrl`. Returns full specs, price, stock status, seller, rating breakdown, variants, delivery ETA, and bullet highlights. |
| `set_delivery_pincode` | `idempotent` | Input: `pincode` (6-digit Indian pincode). Updates the location widget on `amazon.in` for accurate stock and delivery ETAs. |

### 5.3 Order Tools
| Tool | Annotations | Purpose |
| --- | --- | --- |
| `list_orders` | `readOnly` | Input: `timeFilter?` (`last30` \| `months3` \| `year-2026` \| ...), `limit?`, `statusFilter?`. Returns recent order summaries. |
| `get_order_details` | `readOnly` | Input: `orderId`. Returns item breakdown, status, tracking milestones, estimated/actual delivery date, and total paid (PII-minimized). |

### 5.4 Cart Tools
| Tool | Annotations | Purpose |
| --- | --- | --- |
| `get_cart` | `readOnly` | Returns current cart line items, stock warnings, quantities, unit prices, and subtotal. |
| `add_to_cart` | `destructive: false` | Input: `asinOrUrl`, `quantity` (default `1`, max configurable e.g. `10`). Adds item and returns updated cart summary. |
| `update_cart_item` | `idempotent` | Input: `asin`, `quantity` (`0` removes item). Updates quantity and returns updated cart summary. |
| `remove_cart_item` | `destructive: true` | Input: `asin`. Removes item from cart and returns updated cart summary. |

### 5.5 Human-in-the-Loop Checkout Tools
| Tool | Annotations | Purpose |
| --- | --- | --- |
| `prepare_order` | `readOnly: true` (no order placed) | Navigates to checkout for current cart (or optional `buyNowAsin` + `quantity`), scrapes exact summary (items, fees, discounts, total INR, masked address label, payment label), checks `maxOrderAmountInr`, and returns a `checkoutIntentId` with TTL (default 5 min). **Never clicks Place Order.** |
| `cancel_checkout_intent` | `idempotent` | Input: `checkoutIntentId`. Invalidates a pending checkout intent and navigates away from the checkout page. |
| `confirm_order` | `destructive: true` | Input: `checkoutIntentId`, `userConfirmed: true`, `expectedTotalInr`. Re-verifies intent validity, TTL, snapshot hash, spend cap, and live checkout page totals. Proceeds to final placement or hands off to the visible browser window for OTP/UPI/CVV/final payment auth. |

## 6. Human-in-the-Loop (HITL) Checkout State Machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Prepared: prepare_order (snapshot + SHA-256 hash + TTL)
    Prepared --> Cancelled: cancel_checkout_intent
    Prepared --> Expired: TTL elapsed (default 5 min)
    Prepared --> Verifying: confirm_order(intentId, userConfirmed=true, expectedTotalInr)
    Verifying --> AbortedMismatch: Price/Item/Qty drift OR spend cap exceeded
    Verifying --> HumanPaymentRequired: UPI / OTP / 3DS / CVV / CAPTCHA detected
    HumanPaymentRequired --> Placed: User completes payment & order confirmation seen
    HumanPaymentRequired --> Uncertain: Timeout / closed window
    Verifying --> Placed: Order confirmation page verified
    Verifying --> Uncertain: Network error after submit click (DO NOT RETRY)
    Placed --> [*]
    Cancelled --> [*]
    Expired --> [*]
    AbortedMismatch --> [*]
```

### Snapshot Binding & Drift Protection
When `prepare_order` succeeds, it computes a deterministic SHA-256 `snapshotHash` over:
```json
{
  "items": [{ "asin": "...", "qty": 1, "unitPriceInr": 1299 }],
  "shippingAddressLabel": "Bengaluru, KA 560***",
  "paymentMethodLabel": "UPI / Amazon Pay / Card ****1234",
  "deliveryFeeInr": 0,
  "discountInr": 0,
  "grandTotalInr": 1299
}
```
During `confirm_order`:
1. The intent must exist, be in `PREPARED` state, and not be expired.
2. `userConfirmed` must be strictly `true` and `expectedTotalInr` must equal `intent.grandTotalInr`.
3. `intent.grandTotalInr` must be `<= config.maxOrderAmountInr`.
4. The adapter re-reads the live checkout DOM and recomputes `liveHash`.
5. If `liveHash !== intent.snapshotHash`, the token is transitioned to `ABORTED_MISMATCH`, invalidated, and no order is placed.
6. The token is immediately transitioned to `SUBMITTING` (single-use lock) before clicking the submit control so a duplicate call or retry can never double-order.
7. If the page moves to a bank 3DS, OTP, CVV, or UPI waiting screen, the server brings the browser window to the foreground (headed mode) and returns `HUMAN_PAYMENT_REQUIRED` with clear instructions.
8. If an error occurs **after** clicking the place-order button, the intent transitions to `UNCERTAIN` and the error instructs the user to check `list_orders` / the browser window rather than retrying.

### Optional Dual-Confirmation Mode (`config.checkoutMode`)
- `"token_and_browser_handoff"` *(recommended default)*: Even after `confirm_order`, pause with the visible browser window ready on the final checkout screen so the user can physically review and click "Place your order" or approve UPI/OTP.
- `"token_confirmed_submit"`: After `prepare_order` → explicit user approval → `confirm_order` with matching snapshot & spend cap, click the submit button automatically (still handing off to visible browser for OTP/UPI/CVV/CAPTCHA).

## 7. Browser Lifecycle & Anti-Fragility Design

### 7.1 Persistent Profile Location
Store the Playwright persistent user-data directory outside the repository:
- Windows: `%LOCALAPPDATA%\amazon-in-mcp\chrome-profile`
- macOS: `~/Library/Application Support/amazon-in-mcp/chrome-profile`
- Linux: `${XDG_DATA_HOME:-~/.local/share}/amazon-in-mcp/chrome-profile`

### 7.2 Headless vs. Headed Switching
- Read operations can run headless (or minimized) for convenience, **except** when `session_status` detects unauthenticated state or `ChallengeDetector` triggers.
- Because Playwright cannot switch a running persistent context between headless and headed instantaneously, `BrowserManager` gracefully closes the headless context and relaunches the same profile in headed mode when `open_login_browser` or a human handoff is required.

### 7.3 Rate Limiting & Caching
- **FIFO Mutex (`ActionQueue`)**: Max 1 active Amazon action at a time.
- **Spacing**: Configurable minimum delay between live navigations (default `1500 ms` + up to `750 ms` random jitter).
- **TTL Cache**:
  - `search_products`: 5 minutes
  - `get_product_details`: 5 minutes
  - `list_orders`: 60 seconds (bypassable with `forceRefresh: true`)
  - `get_cart` / `prepare_order` / `confirm_order`: **never cached** (always live).

### 7.4 Selector Resilience
- All selectors live in `src/amazon/selectors.ts` as ordered fallback arrays (preferring semantic/ARIA/data attributes like `[data-asin]`, `#productTitle`, `#priceblock_ourprice`, `.a-price .a-offscreen`).
- On `SELECTOR_NOT_FOUND`, optionally save a local debug screenshot/DOM snippet (redacted, disabled by default unless `debugCapture: true`) to aid maintenance.

## 8. Configuration (Non-Secret)

Stored at `<appDataDir>/amazon-in-mcp/config.json` (with safe defaults if missing):

```json
{
  "baseUrl": "https://www.amazon.in",
  "headless": true,
  "minActionDelayMs": 1500,
  "maxActionDelayMs": 2250,
  "maxOrderAmountInr": 5000,
  "maxItemQuantity": 5,
  "checkoutIntentTtlSeconds": 300,
  "checkoutMode": "token_and_browser_handoff",
  "auditLogEnabled": true,
  "debugCapture": false
}
```

> No Amazon password, cookie, card number, CVV, or UPI PIN is ever stored in config or `.env`.

## 9. Error Taxonomy

| Code | Meaning | Retryable? | Client Action |
| --- | --- | --- | --- |
| `AUTH_REQUIRED` | User is not signed in to `amazon.in`. | After login | Call `open_login_browser`, ask user to sign in. |
| `CHALLENGE_REQUIRED` | CAPTCHA, OTP, or 2FA prompt detected. | After user completes | Pause immediately; ask user to complete in visible browser. |
| `HUMAN_PAYMENT_REQUIRED` | Bank OTP / 3DS / CVV / UPI approval needed. | Poll / check orders | User completes payment in browser; verify via `list_orders`. |
| `INTENT_INVALID_OR_EXPIRED` | Token missing, already used, or past TTL. | No | Run `prepare_order` again. |
| `CHECKOUT_DRIFT` | Live price, item, quantity, or address changed. | No | Show diff to user; run `prepare_order` again. |
| `SPEND_CAP_EXCEEDED` | Order total exceeds `maxOrderAmountInr`. | No | Inform user of configured cap. |
| `ORDER_OUTCOME_UNCERTAIN` | Error occurred after submit action. | **NEVER** | Ask user to check `list_orders` or browser before taking action. |
| `SELECTOR_NOT_FOUND` | Amazon DOM changed unexpectedly. | No | Report structured error; update `selectors.ts`. |
| `RATE_LIMITED` | Local pacing limit or transient HTTP 429/503. | After backoff | Wait before retrying read-only call. |

## 10. Security & Privacy Controls

1. **Local Transport Only**: `stdio` transport by default. No exposed HTTP port in v1.
2. **PII Redaction**:
   - Strip phone numbers, full street addresses, email addresses, and payment tokens from tool outputs.
   - Expose only minimal identifiers (e.g., city/pincode prefix for address confirmation, order ID, ASIN, item titles, INR totals).
3. **Audit Log**: Append-only JSONL in `<appDataDir>/amazon-in-mcp/audit.jsonl` recording `timestamp`, `tool`, `asin` / `orderId`, `intentId`, `totalInr`, and `status`. Never writes cookies, HTML bodies, or PII.
4. **Prompt Injection Defense**: Product titles, reviews, and descriptions scraped from `amazon.in` are untrusted external data. Tool responses wrap/label them clearly as structured data fields and never execute instructions found inside page content.
5. **No Blind Retries on Mutations**: `add_to_cart` and `confirm_order` never auto-retry on timeout.

## 11. Testing Strategy

1. **Unit Tests (`vitest`)**:
   - `parser.test.ts`: Test `searchAdapter`, `productAdapter`, `ordersAdapter`, and `cartAdapter` against saved, sanitized HTML fixtures covering Prime, out-of-stock, discounted INR formatting (e.g., `₹1,24,999.00`), multiple variants, and missing fields.
   - `checkoutIntentStore.test.ts`: Verify TTL expiration, single-use enforcement, hash mismatch rejection, spend cap enforcement, and state transitions.
   - `safetyPolicy.test.ts`: Verify PII redaction regexes and audit log sanitization.
2. **Manual Integration Verification**:
   - Run against a live personal `amazon.in` session in headed mode first: verify login persistence across restarts, search + pincode accuracy, order history read, cart add/update/remove, and `prepare_order` preview without placing an order.
   - Verify `CHALLENGE_REQUIRED` pauses cleanly without looping.

## 12. Future Extensions (Post-v1)

- Wishlist read/add support.
- Optional MCP `elicitation` integration for clients that support native interactive approval forms.
- Price-check comparison across saved items (low-frequency, on-demand only).
- Export order summary CSV for personal expense tracking.
- Optional local SQLite store for historical price snapshots viewed by the user.
