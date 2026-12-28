export function cleanText(raw: string | null | undefined): string {
  if (!raw) {
    return "";
  }
  return raw.replace(/\s+/g, " ").trim();
}

export function parseInrPrice(raw: string | null | undefined): number | null {
  if (!raw) {
    return null;
  }
  const normalized = raw.replace(/[₹,\s]/g, "").replace(/^Rs\.?/i, "");
  const match = normalized.match(/\d+(?:\.\d{1,2})?/);
  if (!match) {
    return null;
  }
  const value = Number.parseFloat(match[0]);
  return Number.isFinite(value) ? value : null;
}

export function extractAsin(asinOrUrl: string): string | null {
  const trimmed = asinOrUrl.trim();
  if (/^[A-Z0-9]{10}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  const match = trimmed.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Extract a human-readable order date (e.g. "12 December 2026") from raw
 * order-card header or order-details text, stripping labels like "Order placed".
 */
export function extractOrderDateFromText(raw: string | null | undefined): string {
  const cleaned = cleanText(raw);
  if (!cleaned) {
    return "";
  }
  const dateMatch = cleaned.match(/\b(\d{1,2}\s+[A-Za-z]+\s+\d{4})\b/);
  if (dateMatch) {
    return dateMatch[1];
  }
  return cleaned.replace(/^(?:order\s+placed|ordered\s+on)\s*:?\s*/i, "").trim();
}

/**
 * Extract an INR order total from raw order header or summary text when
 * dedicated total selectors miss.
 */
export function extractOrderTotalFromText(raw: string | null | undefined): number | null {
  const cleaned = cleanText(raw);
  if (!cleaned) {
    return null;
  }
  const labeledMatch = cleaned.match(
    /(?:grand\s+total|order\s+total|total)\s*:?\s*(?:₹|Rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  if (labeledMatch) {
    return parseInrPrice(labeledMatch[1]);
  }
  const currencyMatch = cleaned.match(/(?:₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (currencyMatch) {
    return parseInrPrice(currencyMatch[1]);
  }
  return null;
}

/**
 * Parse a star rating from text like "4.3 out of 5 stars" or "4.5".
 */
export function parseRating(raw: string | null | undefined): number | null {
  const cleaned = cleanText(raw);
  if (!cleaned) {
    return null;
  }
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:out of 5|stars?)?/i);
  if (!match) {
    return null;
  }
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) && value >= 0 && value <= 5 ? value : null;
}

/**
 * Parse a review count from text like "1,234 ratings", "(4,567)", or "1.2K".
 */
export function parseReviewCount(raw: string | null | undefined): number | null {
  const cleaned = cleanText(raw);
  if (!cleaned) {
    return null;
  }
  const compactMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*([KM])\b/i);
  if (compactMatch) {
    const num = Number.parseFloat(compactMatch[1]);
    const mult = compactMatch[2].toUpperCase() === "M" ? 1_000_000 : 1_000;
    return Number.isFinite(num) ? Math.round(num * mult) : null;
  }
  const intMatch = cleaned.match(/[\d,]+/);
  if (!intMatch) {
    return null;
  }
  const value = Number.parseInt(intMatch[0].replace(/,/g, ""), 10);
  return Number.isFinite(value) ? value : null;
}
