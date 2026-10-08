/**
 * XML entity escaping helper.
 */
export function escapeXml(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Wrap text inside CDATA block safely (avoiding nested CDATA issues).
 */
export function wrapCdata(str: string | null | undefined): string {
  if (!str) return "";
  const sanitized = String(str).replace(/\]\]>/g, "]]]]><![CDATA[>");
  return `<![CDATA[${sanitized}]]>`;
}

/**
 * Parses diverse date formats (RFC 822, ISO 8601, timestamp numbers) into a valid Date.
 */
export function parseDate(value: unknown): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? undefined : value;
  }
  if (typeof value === "number") {
    const d = new Date(value);
    return isNaN(d.getTime()) ? undefined : d;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? undefined : parsed;
  }
  return undefined;
}

/**
 * Formats a Date into an RFC 822 string (required by RSS 2.0).
 * Example: 'Wed, 02 Oct 2024 13:00:00 GMT'
 */
export function toRfc822(date: Date = new Date()): string {
  return date.toUTCString();
}

/**
 * Formats a Date into an ISO 8601 string (required by Atom 1.0).
 * Example: '2024-10-02T13:00:00.000Z'
 */
export function toIso(date: Date = new Date()): string {
  return date.toISOString();
}

const HTML_IMG_REGEX = /<img[^>]+src=["']([^"']+)["']/i;

/**
 * Extracts the first image URL from an HTML content string.
 */
export function extractFirstImage(html: string | undefined): string | undefined {
  if (!html) return undefined;
  const match = html.match(HTML_IMG_REGEX);
  return match?.[1]?.trim() || undefined;
}

/**
 * Resolves a potentially relative URL against a base URL.
 */
export function resolveUrl(relativeOrAbsolute: string, baseUrl?: string): string {
  if (!baseUrl) return relativeOrAbsolute;
  try {
    return new URL(relativeOrAbsolute, baseUrl).toString();
  } catch {
    return relativeOrAbsolute;
  }
}

/**
 * Runs an asynchronous mapping function over an array with controlled concurrency.
 */
export async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let currentIndex = 0;

  const poolSize = Math.max(1, Math.min(concurrency, items.length));
  const workers = Array.from({ length: poolSize }, async () => {
    while (currentIndex < items.length) {
      const idx = currentIndex++;
      results[idx] = await fn(items[idx], idx);
    }
  });

  await Promise.all(workers);
  return results;
}
