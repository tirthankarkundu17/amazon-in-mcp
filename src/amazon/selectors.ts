/**
 * Centralized Amazon.in DOM selectors with ordered fallback lists.
 * All markup-specific selectors live here so UI updates only touch this file.
 */
export const SELECTORS = {
  auth: {
    accountName: ["#nav-link-accountList-nav-line-1"],
    navAccountLink: ["#nav-link-accountList"],
    signInForm: ["form[name='signIn']", "#ap_email", "#ap_password"],
    otpForm: ["#auth-mfa-otpcode", "form#auth-mfa-form", "input[name='otpCode']"],
    captchaForm: ["form[action*='validateCaptcha']", "#captchacharacters"],
  },
  location: {
    globalTrigger: ["#nav-global-location-popover-link"],
    pincodeInput: ["#GLUXZipUpdateInput"],
    pincodeApply: ["#GLUXZipUpdate input[type='submit']", "#GLUXZipUpdate"],
    locationText: ["#glow-ingress-line2"],
  },
  search: {
    resultCard: ["div[data-component-type='s-search-result'][data-asin]"],
    title: ["h2 a span", "h2 span"],
    priceWhole: [".a-price .a-offscreen"],
  },
  product: {
    title: ["#productTitle"],
    price: [".a-price .a-offscreen", "#priceblock_ourprice", "#priceblock_dealprice"],
    availability: ["#availability span"],
    bullets: ["#feature-bullets ul li span.a-list-item"],
    addToCartButton: ["#add-to-cart-button"],
  },
  cart: {
    itemRow: ["div[data-name='Active Items'] div[data-asin]"],
    subtotal: ["#sc-subtotal-amount-activecart span"],
    proceedToCheckout: ["input[name='proceedToRetailCheckout']"],
  },
  orders: {
    orderCard: [".order-card", ".js-order-card"],
    orderId: [".yohtmlc-order-id span[dir='ltr']", ".yohtmlc-order-id bdi", ".yohtmlc-order-id"],
    orderDate: [
      ".order-info .a-column:first-child .value",
      ".a-box-group .order-info .a-span3 .value",
      ".order-header .a-column:first-child .a-row:last-child",
      ".order-header .a-span3 .a-color-secondary:not(.a-text-caps)",
      "[data-component='orderDate']",
      ".order-date-invoice-item",
    ],
    orderTotal: [
      ".yohtmlc-order-total .value",
      ".yohtmlc-order-total .a-color-secondary:not(.a-text-caps)",
      ".yohtmlc-order-total",
      ".order-info .a-span2 .value",
      ".order-header .a-span2 .a-row:last-child",
      ".order-header .a-span2 .a-color-secondary:not(.a-text-caps)",
      "[data-component='orderTotal']",
      ".od-grand-total",
      "#od-subtotals .a-row:last-child .a-text-right",
    ],
    orderHeader: [".order-header", ".order-info"],
    nextPage: [".a-pagination li.a-last:not(.a-disabled) a"],
    orderStatus: [".yohtmlc-shipment-status-primary-text", ".delivery-box__primary-text", ".shipment-top-row h3"],
    deliveryEstimate: [".yohtmlc-shipment-status-secondary-text", ".delivery-box__secondary-text"],
    itemLink: [".yohtmlc-product-title a", ".a-fixed-left-grid-col .a-link-normal[href*='/dp/']"],
    itemQuantity: [".item-view-qty", ".product-image__qty"],
    trackingMilestone: [
      "#tracking-events-container .tracking-event-row",
      ".milestone-primaryMessage",
      "[data-test-id='tracking-event']",
      ".pt-promise-main-slot",
    ],
  },
  checkout: {
    placeOrderButton: ["input[name='placeYourOrder1']", "#submitOrderButtonId input"],
    grandTotal: [".grand-total-price", "#subtotals-marketplace-table .grand-total-price"],
  },
} as const;
