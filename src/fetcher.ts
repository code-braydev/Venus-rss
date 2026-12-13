import { FeedError } from "./errors.js";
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

const DEFAULT_TIMEOUT = 15000;

/**
 * Fetches a single feed and parses it.
 */
async function fetchSingleFeed(
  url: string,
  options: FetchFeedOptions = {},
): Promise<FeedChannel> {
  const fetchFn = options.fetcher ?? (globalThis.fetch as CustomFetcher | undefined);
  if (!fetchFn) {
    throw new FeedError("NETWORK_ERROR", "No fetch implementation available in current runtime.", { url });
  }

  if (options.signal?.aborted) {
    throw new FeedError("ABORTED", `Feed request to "${url}" was aborted.`, {
      url,
      cause: options.signal.reason,
    });
  }

  const headers = new Headers(options.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", DEFAULT_ACCEPT);
  }

  const timeout = options.timeout ?? DEFAULT_TIMEOUT;
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  if (timeout > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
  }

  const onExternalAbort = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", onExternalAbort, { once: true });

  try {
    let response: Awaited<ReturnType<CustomFetcher>>;
    try {
      response = await fetchFn(url, { headers, signal: controller.signal });
    } catch (err) {
      if (timedOut) {
        throw new FeedError("TIMEOUT", `Feed request to "${url}" timed out after ${timeout}ms.`, { url, cause: err });
      }
      if (controller.signal.aborted) {
        throw new FeedError("ABORTED", `Feed request to "${url}" was aborted.`, { url, cause: err });
      }
      if (err instanceof FeedError) throw err;
      throw new FeedError(
        "NETWORK_ERROR",
        `Network error fetching "${url}": ${err instanceof Error ? err.message : String(err)}`,
        { url, cause: err },
      );
    }

    if (!response.ok) {
      throw new FeedError(
        "HTTP_ERROR",
        `Failed to fetch feed at "${url}": HTTP status ${response.status}`,
        { url, status: response.status },
      );
    }

    let textContent: string;
    if (typeof (response as { text?: unknown }).text === "function") {
      textContent = await (response as Response).text();
    } else if (typeof (response as { data?: unknown }).data === "string") {
      textContent = (response as { data: string }).data;
    } else {
      throw new FeedError("EMPTY_BODY", `Unable to read text response from "${url}".`, {
        url,
        status: response.status,
      });
    }

    if (!textContent.trim()) {
      throw new FeedError("EMPTY_BODY", `Empty response body from "${url}".`, {
        url,
        status: response.status,
      });
    }

    const feed = parseFeed(textContent, {
      mode: options.mode,
      includeRaw: options.includeRaw,
    });

    if (!feed.feedUrl) {
      feed.feedUrl = url;
    }

    return feed;
  } finally {
    if (timer) clearTimeout(timer);
    options.signal?.removeEventListener("abort", onExternalAbort);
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
    mergedItems = feeds
      .flatMap((f) => f.items)
      .map((item, index) => ({ item, index, time: parseDate(item.pubDate)?.getTime() }))
      .sort((a, b) => {
        // Newest first; undated items go last, original order preserved.
        if (a.time === undefined && b.time === undefined) return a.index - b.index;
        if (a.time === undefined) return 1;
        if (b.time === undefined) return -1;
        return b.time - a.time || a.index - b.index;
      })
      .map((entry) => entry.item);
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
