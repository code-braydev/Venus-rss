import { describe, expect, it } from "vitest";
import { build, createFeed, parseFeed } from "../src/index.js";

describe("venus-rss builder", () => {
  it("should build and export a valid RSS 2.0 XML", () => {
    const feed = build({
      title: "My Tech Blog",
      link: "https://myblog.com",
      description: "Tech thoughts & code",
      language: "es",
      copyright: "2026 Braydev",
      image: "https://myblog.com/logo.png",
      feedLinks: { rss: "https://myblog.com/rss.xml" },
    });

    feed.addItem({
      title: "First Post",
      link: "https://myblog.com/posts/1",
      description: "Introduction post",
      content: "<p>Hello <b>World</b></p>",
      pubDate: new Date("2026-10-01T12:00:00Z"),
      author: "Brayan",
      categories: ["Coding", "TypeScript"],
      enclosure: {
        url: "https://myblog.com/audio.mp3",
        type: "audio/mpeg",
        length: 5000,
      },
    });

    const xml = feed.toRss2();

    expect(xml).toContain("<title>My Tech Blog</title>");
    expect(xml).toContain("<link>https://myblog.com</link>");
    expect(xml).toContain("<language>es</language>");
    expect(xml).toContain("<content:encoded><![CDATA[<p>Hello <b>World</b></p>]]></content:encoded>");
    expect(xml).toContain('<enclosure url="https://myblog.com/audio.mp3" length="5000" type="audio/mpeg"/>');

    // Round-trip verification:
    const parsed = parseFeed(xml);
    expect(parsed.type).toBe("rss");
    expect(parsed.title).toBe("My Tech Blog");
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].title).toBe("First Post");
    expect(parsed.items[0].link).toBe("https://myblog.com/posts/1");
    expect(parsed.items[0].content).toBe("<p>Hello <b>World</b></p>");
    expect(parsed.items[0].categories).toEqual(["Coding", "TypeScript"]);
  });

  it("should build and export a valid Atom 1.0 XML", () => {
    const feed = createFeed({
      title: "Atom Feed Title",
      link: "https://example.org",
      description: "Atom Subtitle",
      author: { name: "Author Name", email: "author@example.org" },
      feedLinks: { atom: "https://example.org/atom.xml" },
    });

    feed.addItem({
      title: "Atom Entry 1",
      link: "https://example.org/entry-1",
      id: "urn:custom:id-1",
      description: "Summary text",
      pubDate: new Date("2026-10-02T10:00:00Z"),
      content: "<div>Atom HTML</div>",
      author: { name: "Co-Author" },
    });

    const atomXml = feed.toAtom();

    expect(atomXml).toContain("<feed xmlns=\"http://www.w3.org/2005/Atom\">");
    expect(atomXml).toContain("<title>Atom Feed Title</title>");
    expect(atomXml).toContain("<id>https://example.org</id>");
    expect(atomXml).toContain("<author>");
    expect(atomXml).toContain("<name>Author Name</name>");
    expect(atomXml).toContain("<id>urn:custom:id-1</id>");

    // Round-trip verification:
    const parsed = parseFeed(atomXml);
    expect(parsed.type).toBe("atom");
    expect(parsed.title).toBe("Atom Feed Title");
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].title).toBe("Atom Entry 1");
    expect(parsed.items[0].id).toBe("urn:custom:id-1");
    expect(parsed.items[0].content).toBe("<div>Atom HTML</div>");
  });

  it("should build and export a valid JSON Feed 1.1", () => {
    const feed = build({
      title: "JSON Feed Test",
      link: "https://jsonblog.dev",
      description: "Feed description",
      feedLinks: { json: "https://jsonblog.dev/feed.json" },
      author: { name: "Dev" },
    });

    feed.addItem({
      title: "Article A",
      link: "https://jsonblog.dev/a",
      content: "<p>Article content</p>",
      pubDate: new Date("2026-10-05T08:00:00Z"),
    });

    const jsonString = feed.toJson();
    const parsedJson = JSON.parse(jsonString);

    expect(parsedJson.version).toBe("https://jsonfeed.org/version/1.1");
    expect(parsedJson.title).toBe("JSON Feed Test");
    expect(parsedJson.items).toHaveLength(1);
    expect(parsedJson.items[0].title).toBe("Article A");

    // Round-trip with our parser:
    const feedParsed = parseFeed(jsonString);
    expect(feedParsed.type).toBe("json");
    expect(feedParsed.title).toBe("JSON Feed Test");
    expect(feedParsed.items[0].title).toBe("Article A");
  });
});
