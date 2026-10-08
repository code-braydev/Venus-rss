import { afterEach, describe, expect, it, vi } from "vitest";
import { discover, discoverFromHtml, discoverRss } from "../src/index.js";

describe("venus-rss discover", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sampleHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Blog Example</title>
        <link rel="alternate" type="application/rss+xml" title="Main RSS Feed" href="/rss.xml" />
        <link rel="alternate" type="application/atom+xml" title="Atom Feed" href="https://example.com/atom.xml" />
        <link rel="alternate" type="application/feed+json" title="JSON Feed" href="/feed.json" />
        <link rel="stylesheet" href="/style.css" />
      </head>
      <body>
        <h1>Welcome</h1>
      </body>
    </html>
  `;

  it("should extract feed links synchronously from HTML string", () => {
    const feeds = discoverFromHtml(sampleHtml, "https://example.com");

    expect(feeds).toHaveLength(3);
    expect(feeds[0]).toEqual({
      title: "Main RSS Feed",
      url: "https://example.com/rss.xml",
      type: "rss",
    });
    expect(feeds[1]).toEqual({
      title: "Atom Feed",
      url: "https://example.com/atom.xml",
      type: "atom",
    });
    expect(feeds[2]).toEqual({
      title: "JSON Feed",
      url: "https://example.com/feed.json",
      type: "json",
    });
  });

  it("should fetch a webpage and discover feeds automatically", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(sampleHtml, {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );

    const feeds = await discover("https://example.com/blog");

    expect(feeds).toHaveLength(3);
    expect(feeds[0].url).toBe("https://example.com/rss.xml");
  });

  it("should return empty array if no feed links exist", () => {
    const htmlNoFeeds = "<html><head><link rel=\"stylesheet\" href=\"style.css\"></head></html>";
    const feeds = discoverFromHtml(htmlNoFeeds, "https://example.com");
    expect(feeds).toEqual([]);
  });
});
