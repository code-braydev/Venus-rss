import { FeedError } from "./errors.js";
import type { CustomFetcher, DiscoveredFeed } from "./types.js";
import { decodeEntities, resolveUrl } from "./utils.js";

const LINK_TAG_REGEX = /<link\b([^>]*)\/?>/gi;
const ATTR_REGEX = /([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;

function parseAttributes(tagContent: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  let match: RegExpExecArray | null;

  while ((match = ATTR_REGEX.exec(tagContent)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = value;
  }

  return attrs;
}

function detectFeedType(mimeType: string): "rss" | "atom" | "json" | null {
  const lower = mimeType.toLowerCase();
  if (lower.includes("rss")) return "rss";
  if (lower.includes("atom")) return "atom";
  // Only JSON Feed; plain `application/json` / oEmbed links are not feeds.
  if (lower.includes("feed+json")) return "json";
  return null;
}

/**
 * Discovers feed links from an HTML string synchronously.
 */
export function discoverFromHtml(html: string, baseUrl?: string): DiscoveredFeed[] {
  if (!html || typeof html !== "string") {
    return [];
  }

  const feeds: DiscoveredFeed[] = [];
  const seenUrls = new Set<string>();

  let match: RegExpExecArray | null;
  while ((match = LINK_TAG_REGEX.exec(html)) !== null) {
    const rawAttrs = match[1];
    const attrs = parseAttributes(rawAttrs);

    const rel = (attrs["rel"] ?? "").toLowerCase().trim();
    const type = (attrs["type"] ?? "").toLowerCase().trim();
    const href = attrs["href"]?.trim();

    if (!href) continue;

    // Must be rel="alternate" and recognized feed MIME type
    if (rel.split(/\s+/).includes("alternate")) {
      const feedType = detectFeedType(type);
      if (feedType) {
        const fullUrl = resolveUrl(href, baseUrl);
        if (!seenUrls.has(fullUrl)) {
          seenUrls.add(fullUrl);
          feeds.push({
            title: attrs["title"] ? decodeEntities(attrs["title"].trim()) : undefined,
            url: fullUrl,
            type: feedType,
          });
        }
      }
    }
  }

  return feeds;
}

/**
 * Discovers feeds from an HTML string OR fetches a web page URL and discovers feeds on it.
 */
export async function discoverFeeds(
  htmlOrUrl: string,
  options: { baseUrl?: string; fetcher?: CustomFetcher } = {},
): Promise<DiscoveredFeed[]> {
  const input = htmlOrUrl.trim();

  // If it's a URL, fetch HTML first
  if (input.startsWith("http://") || input.startsWith("https://")) {
    const fetchFn = options.fetcher ?? (globalThis.fetch as CustomFetcher);
    if (!fetchFn) {
      throw new FeedError("NETWORK_ERROR", "No fetch implementation available in current runtime.", { url: input });
    }

    let response: Awaited<ReturnType<CustomFetcher>>;
    try {
      response = await fetchFn(input, {
        headers: {
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
    } catch (err) {
      if (err instanceof FeedError) throw err;
      throw new FeedError(
        "NETWORK_ERROR",
        `Network error fetching "${input}": ${err instanceof Error ? err.message : String(err)}`,
        { url: input, cause: err },
      );
    }

    if (!response.ok) {
      throw new FeedError(
        "HTTP_ERROR",
        `Failed to fetch URL for discovery: status ${response.status}`,
        { url: input, status: response.status },
      );
    }

    const html =
      typeof (response as { text?: unknown }).text === "function"
        ? await (response as Response).text()
        : typeof (response as { data?: unknown }).data === "string"
          ? (response as { data: string }).data
          : "";
    return discoverFromHtml(html, options.baseUrl ?? input);
  }

  // Otherwise, treat as raw HTML
  return discoverFromHtml(input, options.baseUrl);
}

/** Alias for discoverFeeds */
export const discover = discoverFeeds;
/** Alias for discoverFeeds */
export const discoverRss = discoverFeeds;
