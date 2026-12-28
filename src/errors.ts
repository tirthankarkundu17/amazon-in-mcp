export type ErrorCode =
  | "AUTH_REQUIRED"
  | "CHALLENGE_REQUIRED"
  | "HUMAN_PAYMENT_REQUIRED"
  | "INTENT_INVALID_OR_EXPIRED"
  | "CHECKOUT_DRIFT"
  | "SPEND_CAP_EXCEEDED"
  | "ORDER_OUTCOME_UNCERTAIN"
  | "SELECTOR_NOT_FOUND"
  | "RATE_LIMITED"
  | "NOT_IMPLEMENTED";

export class AmazonMcpError extends Error {
  public readonly code: ErrorCode;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    options?: { retryable?: boolean; details?: Record<string, unknown>; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = "AmazonMcpError";
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.details = options?.details;
  }
}

export function notImplemented(feature: string): never {
  throw new AmazonMcpError("NOT_IMPLEMENTED", `${feature} is not implemented yet.`);
}
