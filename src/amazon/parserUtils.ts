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
