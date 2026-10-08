import { describe, expect, it } from "vitest";
import { parse, parseFeed, parseRss } from "../src/index.js";

describe("venus-rss parser", () => {
  it("should parse a standard RSS 2.0 feed", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Venus Blog</title>
          <link>https://venus.dev</link>
          <description>Network updates</description>
          <language>en-US</language>
          <item>
            <title>Release 1.0</title>
            <link>https://venus.dev/release-1</link>
            <guid>tag:venus:1</guid>
            <description>First release of the library</description>
            <pubDate>Mon, 06 Oct 2026 12:00:00 GMT</pubDate>
            <category>Tech</category>
            <category>OpenSource</category>
            <enclosure url="https://venus.dev/podcast.mp3" length="1048576" type="audio/mpeg"/>
          </item>
        </channel>
      </rss>`;

    const feed = parseFeed(xml);

    expect(feed.type).toBe("rss");
    expect(feed.title).toBe("Venus Blog");
    expect(feed.link).toBe("https://venus.dev");
    expect(feed.language).toBe("en-US");
    expect(feed.items).toHaveLength(1);

    const item = feed.items[0];
    expect(item.title).toBe("Release 1.0");
    expect(item.link).toBe("https://venus.dev/release-1");
    expect(item.id).toBe("tag:venus:1");
    expect(item.categories).toEqual(["Tech", "OpenSource"]);
    expect(item.enclosure).toEqual({
      url: "https://venus.dev/podcast.mp3",
      length: 1048576,
      type: "audio/mpeg",
    });
  });

  it("should parse an Atom 1.0 feed", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Atom Feed</title>
        <subtitle>Atom Subtitle</subtitle>
        <link href="https://example.com" rel="alternate"/>
        <updated>2026-10-06T12:00:00Z</updated>
        <entry>
          <title>Atom Post</title>
          <link href="https://example.com/post" rel="alternate"/>
          <id>urn:uuid:12345</id>
          <updated>2026-10-06T12:00:00Z</updated>
          <summary>Post summary</summary>
          <content type="html"><![CDATA[<p>Full content</p>]]></content>
          <author>
            <name>Jane Doe</name>
          </author>
          <category term="News"/>
        </entry>
      </feed>`;

    const feed = parse(xml);

    expect(feed.type).toBe("atom");
    expect(feed.title).toBe("Atom Feed");
    expect(feed.description).toBe("Atom Subtitle");
    expect(feed.link).toBe("https://example.com");
    expect(feed.items).toHaveLength(1);

    const item = feed.items[0];
    expect(item.title).toBe("Atom Post");
    expect(item.id).toBe("urn:uuid:12345");
    expect(item.author).toBe("Jane Doe");
    expect(item.description).toBe("Post summary");
    expect(item.content).toBe("<p>Full content</p>");
    expect(item.categories).toEqual(["News"]);
  });

  it("should parse a JSON Feed 1.1", () => {
    const json = JSON.stringify({
      version: "https://jsonfeed.org/version/1.1",
      title: "JSON Feed Test",
      home_page_url: "https://example.com",
      feed_url: "https://example.com/feed.json",
      items: [
        {
          id: "item-1",
          title: "First JSON Item",
          url: "https://example.com/item-1",
          summary: "Summary text",
          date_published: "2026-10-06T12:00:00.000Z",
          tags: ["json", "feeds"],
        },
      ],
    });

    const feed = parseRss(json);

    expect(feed.type).toBe("json");
    expect(feed.title).toBe("JSON Feed Test");
    expect(feed.link).toBe("https://example.com");
    expect(feed.feedUrl).toBe("https://example.com/feed.json");
    expect(feed.items).toHaveLength(1);
    expect(feed.items[0].title).toBe("First JSON Item");
    expect(feed.items[0].id).toBe("item-1");
    expect(feed.items[0].categories).toEqual(["json", "feeds"]);
  });

  it("should extract Media RSS and iTunes podcast tags", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
        <channel>
          <title>Podcast Show</title>
          <item>
            <title>Episode 42</title>
            <itunes:duration>01:15:30</itunes:duration>
            <itunes:episode>42</itunes:episode>
            <itunes:season>2</itunes:season>
            <itunes:explicit>clean</itunes:explicit>
            <itunes:image href="https://example.com/cover42.jpg"/>
            <media:thumbnail url="https://example.com/thumb.jpg" width="300" height="300"/>
            <media:content url="https://example.com/video.mp4" type="video/mp4" medium="video"/>
          </item>
        </channel>
      </rss>`;

    const feed = parseFeed(xml);
    const item = feed.items[0];

    expect(item.itunes).toEqual({
      duration: "01:15:30",
      episode: 42,
      season: 2,
      explicit: false,
      image: "https://example.com/cover42.jpg",
      episodeType: undefined,
    });
    expect(item.media?.thumbnail?.[0].url).toBe("https://example.com/thumb.jpg");
    expect(item.media?.content?.[0].url).toBe("https://example.com/video.mp4");
  });

  it("should resolve image fallback: thumbnail -> enclosure -> HTML img", () => {
    const xmlEnclosure = `
      <rss version="2.0">
        <channel>
          <item>
            <title>Photo Item</title>
            <enclosure url="https://example.com/photo.png" type="image/png"/>
          </item>
        </channel>
      </rss>`;
    expect(parseFeed(xmlEnclosure).items[0].image).toBe("https://example.com/photo.png");

    const xmlHtml = `
      <rss version="2.0">
        <channel>
          <item>
            <title>HTML Item</title>
            <description><![CDATA[<p>Hi</p><img src="https://example.com/inline.webp" alt="pic"/>]]></description>
          </item>
        </channel>
      </rss>`;
    expect(parseFeed(xmlHtml).items[0].image).toBe("https://example.com/inline.webp");
  });

  it("should parse in lenient mode for non-standard XML", () => {
    const weirdXml = `
      <customRoot>
        <title>Weird Channel</title>
        <subtitle>Lenient subtitle</subtitle>
        <entry>
          <title>Weird Item</title>
          <link>https://weird.com/1</link>
          <summary>Some info</summary>
        </entry>
      </customRoot>
    `;

    const feed = parseFeed(weirdXml, { mode: "lenient" });
    expect(feed.title).toBe("Weird Channel");
    expect(feed.items).toHaveLength(1);
    expect(feed.items[0].title).toBe("Weird Item");
  });

  it("should throw in strict mode for invalid feeds", () => {
    expect(() => parseFeed("<invalid></invalid>", { mode: "strict" })).toThrow();
  });
});
