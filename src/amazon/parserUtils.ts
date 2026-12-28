import { notImplemented } from "../errors.js";

export function parseInrPrice(_raw: string | null | undefined): number | null {
  // TODO(PR): Parse strings like "₹1,24,999.00" into numeric INR values.
  notImplemented("parseInrPrice");
}

export function extractAsin(_asinOrUrl: string): string {
  // TODO(PR): Extract 10-character ASIN from raw ASIN or amazon.in URL (/dp/<ASIN>, /gp/product/<ASIN>).
  notImplemented("extractAsin");
}
