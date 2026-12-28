/**
 * Centralized Amazon.in DOM selectors with ordered fallback lists.
 * All markup-specific selectors live here so UI updates only touch this file.
 */
export const SELECTORS = {
  auth: {
    accountName: ["#nav-link-accountList-nav-line-1"],
    signInForm: ["form[name='signIn']", "#ap_email", "#ap_password"],
    otpForm: ["#auth-mfa-otpcode", "form#auth-mfa-form"],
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
  },
  checkout: {
    placeOrderButton: ["input[name='placeYourOrder1']", "#submitOrderButtonId input"],
    grandTotal: [".grand-total-price", "#subtotals-marketplace-table .grand-total-price"],
  },
} as const;
