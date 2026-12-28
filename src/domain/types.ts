export interface SessionStatus {
  authenticated: boolean;
  displayName?: string;
  activePincode?: string;
  challengeDetected?: boolean;
  message: string;
}

export interface ProductSummary {
  asin: string;
  title: string;
  url: string;
  priceInr: number | null;
  mrpInr?: number | null;
  rating?: number | null;
  reviewCount?: number | null;
  isPrime: boolean;
  deliveryText?: string;
}

export interface ProductVariant {
  label: string;
  asin?: string;
  selected: boolean;
  available: boolean;
}

export interface ProductDetails extends ProductSummary {
  brand?: string;
  seller?: string;
  availability: string;
  bullets: string[];
  variants: ProductVariant[];
  deliveryPincode?: string;
}

export interface OrderLineItem {
  title: string;
  asin?: string;
  quantity: number;
  priceInr?: number | null;
}

export interface OrderSummary {
  orderId: string;
  orderDate: string;
  totalInr: number | null;
  status: string;
  deliveryEstimate?: string;
  items: OrderLineItem[];
}

export interface OrderDetails extends OrderSummary {
  trackingMilestones: string[];
  shippingLabel?: string;
  paymentLabel?: string;
}

export interface CartItem {
  asin: string;
  title: string;
  variant?: string;
  quantity: number;
  unitPriceInr: number | null;
  inStock: boolean;
}

export interface CartSummary {
  items: CartItem[];
  totalItems: number;
  subtotalInr: number | null;
}

export interface CheckoutSnapshot {
  items: Array<{
    asin: string;
    title: string;
    variant?: string;
    seller?: string;
    qty: number;
    unitPriceInr: number;
  }>;
  shippingAddressLabel: string;
  paymentMethodLabel: string;
  deliveryFeeInr: number;
  discountInr: number;
  grandTotalInr: number;
  deliveryEstimate?: string;
}

export type CheckoutIntentState =
  | "PREPARED"
  | "VERIFYING"
  | "SUBMITTING"
  | "HUMAN_PAYMENT_REQUIRED"
  | "PLACED"
  | "CANCELLED"
  | "EXPIRED"
  | "ABORTED_MISMATCH"
  | "UNCERTAIN";

export interface CheckoutIntent {
  id: string;
  state: CheckoutIntentState;
  snapshot: CheckoutSnapshot;
  snapshotHash: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface OrderConfirmationResult {
  intentId: string;
  state: CheckoutIntentState;
  orderId?: string;
  totalChargedInr?: number;
  deliveryEstimate?: string;
  message: string;
}
