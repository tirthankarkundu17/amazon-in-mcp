# Project Requirements Document: Amazon.in MCP Server

## 1. Overview

Build a local-first **Model Context Protocol (MCP)** server for **Amazon India (`amazon.in`)** that enables AI assistants to search and inspect products, view the user's orders and tracking status, manage the shopping cart, and prepare/place orders with mandatory **Human-in-the-Loop (HITL)** approval.

Because Amazon does not provide a public consumer API for personal order history, cart management, or checkout, this project uses user-authenticated local browser automation rather than scraping credentials or third-party relays.

## 2. Goals

1. **Product Discovery & Checking**: Search `amazon.in`, inspect product details (price in INR, stock, ratings, variants, seller, delivery ETA to the user's pincode), and compare options.
2. **Order Visibility**: View recent and past orders, order line items, delivery status, tracking updates, and order summaries.
3. **Cart Management**: View current cart contents, add/remove items, update quantities, and inspect subtotals/estimated delivery.
4. **Safe Human-in-the-Loop Ordering**: Prepare a checkout preview and require explicit human verification and confirmation before any order is placed.
5. **Local-First Privacy & Security**: Keep session cookies, browser profiles, and order data strictly on the user's local machine. Never store Amazon passwords or payment secrets in config files or send them to the LLM.

## 3. Non-Goals

- Autonomous or unattended purchasing without explicit human confirmation.
- Bypassing or solving CAPTCHAs, OTPs, 2FA prompts, or anti-bot challenges.
- Storing, extracting, or autofilling passwords, CVVs, UPI PINs, or card numbers.
- High-frequency scraping, price-monitoring farms, or multi-account resale automation.
- Supporting other Amazon regions (`amazon.com`, `amazon.co.uk`, etc.) in v1 (though architecture should avoid unnecessary hardcoding where cheap).
- Publicly hosted multi-tenant SaaS deployment in v1.

## 4. Target Users & Primary Use Cases

- **Primary User**: An individual `amazon.in` shopper using an MCP-compatible AI client (e.g., Antigravity, Claude Desktop, Cursor, VS Code) on their own computer.

### Core User Journeys

| ID | Journey | Description |
| --- | --- | --- |
| UJ-1 | Search & Compare | "Find wireless mechanical keyboards under ₹5,000 with hot-swappable switches and Prime delivery to my pincode." |
| UJ-2 | Check Product Details | "Check the current price, seller, rating, available variants, and delivery date for this Amazon.in link or ASIN." |
| UJ-3 | Check Orders | "Show my active Amazon orders and tell me when each one arrives." |
| UJ-4 | Order History Lookup | "When did I last buy coffee beans on Amazon, and how much did I pay?" |
| UJ-5 | Manage Cart | "Add the 500g pack of this item to my cart and show my cart total." |
| UJ-6 | Human-in-the-Loop Checkout | "Prepare an order for this item using my default address. Show me the exact final summary and wait for my approval before placing it." |
| UJ-7 | Session Recovery | "My Amazon session expired or asked for OTP/CAPTCHA; open the browser so I can complete it manually and then resume." |

## 5. Functional Requirements

### 5.1 Authentication & Session Management
- **FR-1**: The server must use a persistent, locally stored browser profile dedicated to this tool.
- **FR-2**: The server must allow the user to open a visible browser window to sign in manually (including 2FA/OTP/passkeys).
- **FR-3**: The server must never ask for, store, log, or transmit the user's Amazon password.
- **FR-4**: When the server detects a login prompt, OTP challenge, or CAPTCHA, it must pause immediately and return a structured status telling the user to complete the action manually in the visible browser window.
- **FR-5**: Provide a tool to check current session status (authenticated vs. logged out vs. action required) without triggering checkout mutations.

### 5.2 Product Search & Inspection
- **FR-6**: Search `amazon.in` by keyword with optional filters (min/max price in INR, Prime eligibility, sort order, category).
- **FR-7**: Return structured product summaries: ASIN, title, URL, price (INR), MRP/discount if shown, rating, review count, Prime badge, and delivery estimate snippet.
- **FR-8**: Fetch full product details by ASIN or `amazon.in` URL: title, brand, seller, price, availability, key specifications/bullets, variant options (size/color/edition), rating breakdown, and delivery estimate for the active pincode.
- **FR-9**: Support setting or reading the delivery pincode used for availability and ETA checks.

### 5.3 Order History & Tracking
- **FR-10**: List recent orders with optional filters (time range such as last 30 days / 3 months / year, or status such as open/delivered/cancelled).
- **FR-11**: Return order metadata: order ID, order date, total amount (INR), status, delivery date/estimate, and line item summaries (title, ASIN, quantity, price).
- **FR-12**: Fetch detailed status/tracking timeline for a specific order ID (without exposing unnecessary PII like full phone numbers or full street addresses by default).

### 5.4 Cart Management
- **FR-13**: View current cart items (ASIN, title, variant, quantity, unit price, stock warnings, cart subtotal).
- **FR-14**: Add an item to the cart by ASIN/URL and quantity.
- **FR-15**: Update the quantity of an existing cart item or remove it from the cart.

### 5.5 Human-in-the-Loop (HITL) Ordering
- **FR-16**: **Prepare Order (`prepare_order`)**: Navigate to checkout for the cart (or specified item) and generate an immutable preview **without** clicking the final place-order button.
- **FR-17**: The preview must clearly display: items (ASIN, title, variant, quantity), unit prices, discounts/delivery fees, final total (INR), masked/shortened delivery address label, payment method label (e.g., "UPI / Amazon Pay / Card ending XXXX"), and estimated delivery date.
- **FR-18**: The preview must issue a short-lived, single-use confirmation token (`checkout_intent_id`, default TTL 5 minutes) bound to the exact snapshot (items, quantities, address, payment label, total).
- **FR-19**: **Confirm Order (`confirm_order`)**: Execute the final step only when provided a valid, unexpired `checkout_intent_id` plus explicit user confirmation.
- **FR-20**: Before clicking "Place your order", the server must re-verify that the live checkout total, items, and quantity still match the approved snapshot. If the price or availability changed, abort immediately and return a mismatch error requiring a fresh preview.
- **FR-21**: Enforce a configurable maximum order value guard (`maxOrderAmountInr`) that blocks automated confirmation above the user's configured cap unless adjusted locally by the user.
- **FR-22**: **Final Payment Handoff**: For payment methods requiring RBI-mandated 2FA, CVV entry, bank OTP, or UPI app approval, keep the visible browser window open and return a `human_payment_action_required` state until the user completes payment and the order confirmation page appears.
- **FR-23**: Support cancelling an active checkout intent (`cancel_checkout_intent`) cleanly.
- **FR-24**: Return a structured confirmation result (order ID, total charged, delivery estimate) once placed, or an explicit uncertain/pending status if the outcome cannot be confirmed (never blindly retry order submission).

### 5.6 Auditability
- **FR-25**: Maintain a local append-only audit log of mutating actions (`cart_add`, `cart_update`, `cart_remove`, `prepare_order`, `confirm_order`, `order_placed`, `order_aborted`) with timestamps, ASINs, amounts, and outcomes—excluding passwords, cookies, and payment secrets.

## 6. Non-Functional Requirements

| Category | Requirement |
| --- | --- |
| **Security** | Local `stdio` transport by default; browser profile stored outside the repo; zero credential storage; MCP tool annotations (`readOnlyHint`, `destructiveHint`) accurately set on every tool. |
| **Privacy** | Redact sensitive personal data (full street address, phone number, card details) in tool responses unless minimally required for confirmation. |
| **Compliance & Ethics** | Never bypass CAPTCHAs, OTPs, or anti-bot checks; operate at conservative human-like pace with polite caching and no parallel scraping bursts. |
| **Reliability** | Deterministic single-browser action queue (mutex) so concurrent tool calls never corrupt page state. Graceful handling of Amazon DOM variations with clear error codes. |
| **Performance** | Read tools use short TTL caching (e.g., 5 min for product details/search) to minimize redundant requests; typical cached reads return in < 100 ms, live browser reads in ~3–8 s. |
| **Maintainability** | Isolate all `amazon.in` DOM selectors in dedicated adapter modules with fixture-based parser tests so markup changes are fast to diagnose and fix. |
| **Observability** | Structured logs written to `stderr` (never `stdout`, which carries MCP JSON-RPC frames) plus optional debug screenshot capture on parser failures (saved locally, PII-aware). |

## 7. Delivery Phases

### Phase 1: MVP (Read-Only + Session)
- Project scaffolding, MCP server setup, single-browser Playwright controller, persistent profile login flow.
- `session_status`, `open_login_browser`, `search_products`, `get_product_details`, `list_orders`, `get_order_details`.

### Phase 2: Cart & Safe Preparation
- `get_cart`, `add_to_cart`, `update_cart_item`, `remove_cart_item`, `set_delivery_pincode`.
- `prepare_order` (read-only checkout preview) and `cancel_checkout_intent`.

### Phase 3: Human-in-the-Loop Checkout & Hardening
- `confirm_order` with snapshot re-verification, spend cap guard, single-use intent tokens, idempotency protection, and RBI/UPI/OTP handoff flow.
- Audit logging, local fixture tests, rate limiting, and selector resilience improvements.

## 8. Risks & Constraints

1. **No Official Consumer API**: Amazon UI changes can break selectors without notice. Mitigation: centralized selector modules, multi-selector fallbacks, fixture tests.
2. **Anti-Bot / CAPTCHA / MFA Triggers**: Automated sessions may trigger verification. Mitigation: visible persistent browser profile, conservative rate limits, caching, immediate pause for manual user completion.
3. **Terms of Service Considerations**: Automated access to consumer accounts may conflict with `amazon.in` terms of use. Users operate this strictly for their own personal account, locally, at low volume, and at their own discretion.
4. **Accidental Purchase Risk**: Mitigated by two-phase prepare/confirm, snapshot hash verification, single-use short-lived intent tokens, spend cap, no blind retries, and visible browser handoff for final payment.
5. **Indian Payment Regulations (RBI)**: Card/UPI/NetBanking flows commonly require 2FA/OTP/UPI collect approval. The design embraces this by handing off to the user in the visible browser window rather than attempting to automate payment auth.

## 9. Acceptance Criteria (v1)

- User can log in once via a visible browser window and keep their session across server restarts.
- Searching for a product returns accurate INR prices, ASINs, ratings, and Prime/delivery metadata.
- Listing orders returns recent `amazon.in` orders with accurate statuses and amounts.
- Adding an item to the cart updates the real cart and reflects in `get_cart`.
- Placing an order is **impossible** without first running `prepare_order`, presenting the summary to the user, and calling `confirm_order` with a matching, unexpired token and live-verified total.
- Encountering a login/OTP/CAPTCHA screen cleanly pauses and prompts the user rather than hanging, looping, or failing silently.
