import { afterEach, describe, expect, it, vi } from "vitest";
import { getMultipleRss, getRss } from "../src/index.js";

describe("venus-rss fetcher (single & batch)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const rssSample = (title: string, itemTitle: string, date: string) => `<?xml version="1.0"?>
    <rss version="2.0">
      <channel>
        <title>${title}</title>
        <link>https://example.com</link>
        <description>Test</description>
        <item>
          <title>${itemTitle}</title>
          <link>https://example.com/item</link>
          <pubDate>${date}</pubDate>
        </item>
      </channel>
    </rss>`;

  it("should fetch and parse a single feed from a URL", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(rssSample("Single Feed", "Post 1", "Wed, 07 Oct 2026 12:00:00 GMT"), {
        status: 200,
        headers: { "content-type": "application/rss+xml" },
      }),
    );

    const feed = await getRss("https://example.com/feed.xml");

    expect(feed.title).toBe("Single Feed");
    expect(feed.items[0].title).toBe("Post 1");
  });

  it("should throw when single feed fails with HTTP error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Not Found", { status: 404 }),
    );

    await expect(getRss("https://example.com/404")).rejects.toThrow("HTTP status 404");
  });

  it("should fetch multiple feeds in batch in a single call", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("feed1")) {
        return new Response(rssSample("Feed 1", "Item A", "Mon, 05 Oct 2026 10:00:00 GMT"));
      }
      if (url.includes("feed2")) {
        return new Response(rssSample("Feed 2", "Item B", "Tue, 06 Oct 2026 12:00:00 GMT"));
      }
      return new Response("Not found", { status: 404 });
    });

    const urls = [
      "https://example.com/feed1.xml",
      "https://example.com/feed2.xml",
      "https://example.com/fail.xml",
    ];

    const batch = await getRss(urls, { concurrency: 2 });

    expect(batch.results).toHaveLength(3);
    expect(batch.feeds).toHaveLength(2);
    expect(batch.errors).toHaveLength(1);
    expect(batch.errors[0].url).toBe("https://example.com/fail.xml");

    expect(batch.feeds[0].title).toBe("Feed 1");
    expect(batch.feeds[1].title).toBe("Feed 2");
  });

  it("should merge multiple feeds chronologically with merge: true", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("old")) {
        return new Response(rssSample("Old Feed", "Old Item", "Mon, 01 Oct 2026 00:00:00 GMT"));
      }
      return new Response(rssSample("New Feed", "New Item", "Thu, 08 Oct 2026 00:00:00 GMT"));
    });

    const batch = await getMultipleRss(
      ["https://example.com/old.xml", "https://example.com/new.xml"],
      { merge: true },
    );

    expect(batch.items).toBeDefined();
    expect(batch.items).toHaveLength(2);
    // Newest first:
    expect(batch.items![0].title).toBe("New Item");
    expect(batch.items![1].title).toBe("Old Item");
  });

  it("should support custom fetcher (like Venus or custom client)", async () => {
    const customFetcher = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => rssSample("Custom Feed", "Custom Item", "Wed, 07 Oct 2026 12:00:00 GMT"),
    });

    const feed = await getRss("https://example.com/custom.xml", {
      fetcher: customFetcher,
    });

    expect(customFetcher).toHaveBeenCalledTimes(1);
    expect(feed.title).toBe("Custom Feed");
  });
});
