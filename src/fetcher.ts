import { parseFeed } from "./parser.js";
import type {
  BatchFeedResult,
  BatchFetchOptions,
  BatchResult,
  CustomFetcher,
  FeedChannel,
  FeedItem,
  FetchFeedOptions,
} from "./types.js";
import { mapConcurrent, parseDate } from "./utils.js";

const DEFAULT_ACCEPT =
  "application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, text/plain;q=0.9, */*;q=0.8";

/**
 * Fetches a single feed and parses it.
 */
async function fetchSingleFeed(
  url: string,
  options: FetchFeedOptions = {},
): Promise<FeedChannel> {
  const fetchFn = options.fetcher ?? (globalThis.fetch as CustomFetcher);
  if (!fetchFn) {
    throw new Error("No fetch implementation available in current runtime.");
  }

  const headers = new Headers(options.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", DEFAULT_ACCEPT);
  }

  // Handle timeout & abort signal
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  if (options.timeout && options.timeout > 0) {
    timer = setTimeout(() => {
      controller.abort(new Error(`Feed request timed out after ${options.timeout}ms`));
    }, options.timeout);
  }

  if (options.signal) {
    options.signal.addEventListener("abort", () => {
      controller.abort(options.signal?.reason);
    });
  }

  try {
    const response = await fetchFn(url, {
      headers,
      signal: controller.signal,
    });

    const isOk = "ok" in response ? response.ok : false;
    if (!isOk) {
      const status = "status" in response ? response.status : "unknown";
      throw new Error(`Failed to fetch feed at "${url}": HTTP status ${status}`);
    }

    let textContent: string;
    if (typeof (response as { text?: unknown }).text === "function") {
      textContent = await (response as Response).text();
    } else if ("data" in response && typeof (response as { data: unknown }).data === "string") {
      textContent = (response as { data: string }).data;
    } else {
      throw new Error(`Unable to read text response from "${url}".`);
    }

    const feed = parseFeed(textContent, {
      mode: options.mode,
      includeRaw: options.includeRaw,
    });

    if (!feed.link && !feed.feedUrl) {
      feed.feedUrl = url;
    }

    return feed;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * Fetches multiple feeds concurrently with controlled concurrency and error resilience.
 */
export async function getMultipleRss(
  urls: string[],
  options: BatchFetchOptions = {},
): Promise<BatchResult> {
  const concurrency = options.concurrency ?? 5;

  const results: BatchFeedResult[] = await mapConcurrent(
    urls,
    concurrency,
    async (url) => {
      try {
        const data = await fetchSingleFeed(url, options);
        return {
          url,
          ok: true,
          data,
          error: null,
        };
      } catch (err) {
        return {
          url,
          ok: false,
          data: null,
          error: err instanceof Error ? err : new Error(String(err)),
        };
      }
    },
  );

  const feeds: FeedChannel[] = [];
  const errors: Array<{ url: string; error: Error }> = [];

  for (const res of results) {
    if (res.ok && res.data) {
      feeds.push(res.data);
    } else if (res.error) {
      errors.push({ url: res.url, error: res.error });
    }
  }

  let mergedItems: FeedItem[] | undefined;
  if (options.merge) {
    mergedItems = feeds.flatMap((f) => f.items);
    mergedItems.sort((a, b) => {
      const dateA = parseDate(a.pubDate)?.getTime() ?? 0;
      const dateB = parseDate(b.pubDate)?.getTime() ?? 0;
      return dateB - dateA; // newest first
    });
  }

  return {
    results,
    feeds,
    items: mergedItems,
    errors,
  };
}

/**
 * Fetches and parses an RSS, Atom or JSON feed from a URL.
 * Supports a single URL or an array of URLs for batch requests.
 */
export async function getRss(
  url: string,
  options?: FetchFeedOptions,
): Promise<FeedChannel>;
export async function getRss(
  urls: string[],
  options?: BatchFetchOptions,
): Promise<BatchResult>;
export async function getRss(
  urls: string | string[],
  options?: BatchFetchOptions,
): Promise<FeedChannel | BatchResult> {
  if (Array.isArray(urls)) {
    return getMultipleRss(urls, options);
  }
  return fetchSingleFeed(urls, options);
}

/** Alias for getRss */
export const fetchFeed = getRss;
