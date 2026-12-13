import { describe, expect, it, vi } from "vitest";
import { discover, discoverFromHtml, FeedError, type CustomFetcher } from "../src/index.js";

describe("discoverFromHtml edge cases", () => {
  it("returns [] for empty or non-string input", () => {
    expect(discoverFromHtml("")).toEqual([]);
    expect(discoverFromHtml(undefined as unknown as string)).toEqual([]);
  });

  it("de-duplicates, and supports single quotes and unquoted attributes", () => {
    const html = `
      <link rel='alternate' type='application/rss+xml' href='/a.xml'>
      <link rel=alternate type=application/rss+xml href=/a.xml>
      <link rel="alternate" type="application/atom+xml" href="/b.xml" title="  Spaced  ">`;
    const feeds = discoverFromHtml(html, "https://x.test");
    expect(feeds.map((f) => f.url)).toEqual(["https://x.test/a.xml", "https://x.test/b.xml"]);
    expect(feeds[1].title).toBe("Spaced");
  });

  it("accepts rel with several tokens and uppercase attributes", () => {
    const feeds = discoverFromHtml(
      `<LINK REL="alternate home" TYPE="Application/RSS+XML" HREF="/f.xml">`,
      "https://x.test",
    );
    expect(feeds).toHaveLength(1);
  });

  it("ignores non-alternate links, non-feed types, and links without href", () => {
    const html = `
      <link rel="canonical" type="application/rss+xml" href="/c.xml">
      <link rel="alternate" type="text/html" href="/page">
      <link rel="alternate" type="application/rss+xml">`;
    expect(discoverFromHtml(html, "https://x.test")).toEqual([]);
  });

  it("keeps relative URLs when no base is given, and survives bad bases", () => {
    const html = `<link rel="alternate" type="application/rss+xml" href="/rel.xml">`;
    expect(discoverFromHtml(html)[0].url).toBe("/rel.xml");
    expect(discoverFromHtml(html, "not a url")[0].url).toBe("/rel.xml");
  });
});

describe("discover()", () => {
  const html = `<link rel="alternate" type="application/rss+xml" href="feed.xml">`;

  it("treats non-URL input as raw HTML", async () => {
    const fetcher = vi.fn();
    const feeds = await discover(html, { baseUrl: "https://x.test/", fetcher });
    expect(feeds[0].url).toBe("https://x.test/feed.xml");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses the page URL as base and reads `data` bodies", async () => {
    const fetcher: CustomFetcher = async () => ({ ok: true, status: 200, data: html }) as never;
    const feeds = await discover("https://x.test/blog/", { fetcher });
    expect(feeds[0].url).toBe("https://x.test/blog/feed.xml");
  });

  it("returns [] when the body is unreadable", async () => {
    const fetcher: CustomFetcher = async () => ({ ok: true, status: 200 }) as never;
    expect(await discover("https://x.test", { fetcher })).toEqual([]);
  });

  it("throws HTTP_ERROR on non-2xx", async () => {
    const fetcher: CustomFetcher = async () => new Response("", { status: 404 });
    await expect(discover("https://x.test", { fetcher })).rejects.toMatchObject({
      code: "HTTP_ERROR",
      status: 404,
    });
  });

  it("throws NETWORK_ERROR when the fetch rejects", async () => {
    const fetcher: CustomFetcher = async () => {
      throw new Error("down");
    };
    const err = await discover("https://x.test", { fetcher }).catch((e) => e);
    expect(err).toBeInstanceOf(FeedError);
    expect(err.code).toBe("NETWORK_ERROR");
  });

  it("throws NETWORK_ERROR when no fetch exists", async () => {
    vi.stubGlobal("fetch", undefined);
    try {
      await expect(discover("https://x.test")).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("discover accuracy", () => {
  it("only reports JSON Feed, not oEmbed or generic JSON endpoints", () => {
    const html = `
      <link rel="alternate" type="application/json+oembed" href="/oembed">
      <link rel="alternate" type="application/json" href="/wp-json/pages/1">
      <link rel="alternate" type="application/feed+json" href="/feed.json">`;
    const feeds = discoverFromHtml(html, "https://x.test");
    expect(feeds).toEqual([{ title: undefined, url: "https://x.test/feed.json", type: "json" }]);
  });

  it("decodes HTML entities in titles", () => {
    const feeds = discoverFromHtml(
      `<link rel="alternate" type="application/rss+xml" title="Blog &raquo; Feed &amp; &#8217;s &#x41; &unknown; &#0;" href="/f">`,
    );
    expect(feeds[0].title).toBe("Blog » Feed & ’s A &unknown; &#0;");
  });
});
