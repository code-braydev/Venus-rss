import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FeedError, parseFeed } from "../src/index.js";

const load = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

describe("fixtures: RSS 2.0 (Hacker News)", () => {
  const feed = parseFeed(load("hn.rss.xml"));

  it("parses channel metadata", () => {
    expect(feed.type).toBe("rss");
    expect(feed.title).toBe("Hacker News");
    expect(feed.link).toBe("https://news.ycombinator.com/");
    expect(feed.updatedAt).toBeInstanceOf(Date);
  });

  it("parses items with real Dates", () => {
    expect(feed.items).toHaveLength(3);
    expect(feed.items[0].pubDate).toBeInstanceOf(Date);
    expect(feed.items[0].id).toBe(feed.items[0].link);
  });
});

describe("fixtures: WordPress RSS", () => {
  const feed = parseFeed(load("wordpress.rss.xml"));

  it("decodes entities and keeps channel details", () => {
    expect(feed.title).toBe("Dev Blog & Tutorials");
    expect(feed.language).toBe("es-ES");
    expect(feed.copyright).toContain("Dev Blog");
    expect(feed.image).toBe("https://devblog.example.com/logo.png");
    expect(feed.items[0].title).toBe("Cómo usar & escapar entidades < correctamente >");
  });

  it("extracts content, categories, author and first image", () => {
    const [post] = feed.items;
    expect(post.content).toContain("Contenido completo");
    expect(post.categories).toEqual(["JavaScript", "Tutorial"]);
    expect(post.author).toBe("Brayan");
    expect(post.image).toBe("https://devblog.example.com/img/1.jpg");
  });

  it("keeps an unparseable date as the raw string", () => {
    expect(feed.items[1].pubDate).toBe("not-a-real-date");
  });
});

describe("fixtures: Atom (GitHub)", () => {
  const feed = parseFeed(load("github.atom.xml"));

  it("parses channel with feedUrl and author", () => {
    expect(feed.type).toBe("atom");
    expect(feed.feedUrl).toBe("https://github.com/braydev.atom");
    expect(feed.author?.name).toBe("braydev");
    expect(feed.link).toBe("https://github.com/braydev");
  });

  it("parses entries with authors, thumbnails and dates", () => {
    const [release] = feed.items;
    expect(release.authors?.[0]).toMatchObject({ name: "braydev", email: "bray@example.com" });
    expect(release.categories).toEqual(["release"]);
    expect(release.image).toContain("avatars.githubusercontent.com");
    expect(release.pubDate).toBeInstanceOf(Date);
    expect(release.updated).toBeInstanceOf(Date);
  });
});

describe("fixtures: podcast (iTunes + Media RSS)", () => {
  const feed = parseFeed(load("podcast.itunes.rss.xml"));

  it("parses channel author, feedUrl and cover", () => {
    expect(feed.feedUrl).toBe("https://podcast.example.com/rss.xml");
    expect(feed.author?.name).toBe("The Code Cast");
    expect(feed.image).toBe("https://podcast.example.com/cover.jpg");
  });

  it("parses enclosure, media and itunes data", () => {
    const [ep] = feed.items;
    expect(ep.enclosure).toEqual({
      url: "https://podcast.example.com/audio/ep12.mp3",
      type: "audio/mpeg",
      length: 98765432,
    });
    expect(ep.media?.thumbnail?.[0]).toMatchObject({ width: 1400, height: 1400 });
    expect(ep.media?.content?.[0].medium).toBe("audio");
    expect(ep.itunes).toMatchObject({
      duration: "01:02:33",
      episode: 12,
      season: 2,
      episodeType: "full",
      explicit: false,
    });
    expect(ep.image).toBe("https://podcast.example.com/ep12-thumb.jpg");
  });

  it("handles an episode without media", () => {
    const ep = feed.items[1];
    expect(ep.media).toBeUndefined();
    expect(ep.itunes?.episode).toBe(11);
  });
});

describe("fixtures: RSS 1.0 (RDF)", () => {
  const feed = parseFeed(load("rdf-1.0.xml"));

  it("parses channel and items with dc:date / dc:creator", () => {
    expect(feed.type).toBe("rss");
    expect(feed.title).toBe("RDF Example Feed");
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0].author).toBe("RDF Author");
    expect(feed.items[0].pubDate).toBeInstanceOf(Date);
  });
});

describe("fixtures: JSON Feed", () => {
  const feed = parseFeed(load("sample.json"));

  it("parses channel", () => {
    expect(feed.type).toBe("json");
    expect(feed.title).toBe("Daring Fireball");
    expect(feed.feedUrl).toBe("https://daringfireball.net/feeds/json");
  });

  it("parses items, authors, tags and attachments", () => {
    expect(feed.items).toHaveLength(3);
    const [first] = feed.items;
    expect(first.authors).toEqual([{ name: "John Gruber", url: undefined }]);
    expect(first.categories).toEqual(["apple", "macbook"]);
    expect(first.enclosure?.type).toBe("application/pdf");
    expect(first.pubDate).toBeInstanceOf(Date);
  });

  it("stringifies numeric ids", () => {
    expect(feed.items.every((i) => typeof i.id === "string")).toBe(true);
  });
});

describe("fixtures: non-standard XML", () => {
  const xml = load("broken-custom.xml");

  it("throws UNSUPPORTED_FORMAT in strict mode", () => {
    try {
      parseFeed(xml);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(FeedError);
      expect((err as FeedError).code).toBe("UNSUPPORTED_FORMAT");
    }
  });

  it("extracts best-effort data in lenient mode", () => {
    const feed = parseFeed(xml, { mode: "lenient" });
    expect(feed.type).toBe("atom");
    expect(feed.title).toBe("Custom Broken CMS");
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0]).toMatchObject({
      title: "Custom Entry 1",
      link: "https://custom.example.com/1",
      categories: ["custom"],
      image: "https://custom.example.com/t1.jpg",
    });
    expect(feed.items[1].content).toBe("Plain content here");
  });

  it("attaches raw nodes only when includeRaw is set", () => {
    expect(parseFeed(xml, { mode: "lenient" }).items[0].raw).toBeUndefined();
    expect(parseFeed(xml, { mode: "lenient", includeRaw: true }).items[0].raw).toBeDefined();
  });
});

describe("parser edge cases", () => {
  it("keeps numeric-looking text as strings", () => {
    const feed = parseFeed(
      `<rss><channel><title>T</title><item><title>2026</title><guid>007</guid></item></channel></rss>`,
    );
    expect(feed.items[0].title).toBe("2026");
    expect(feed.items[0].id).toBe("007");
  });

  it("rejects empty or non-string content", () => {
    expect(() => parseFeed("   ")).toThrow(FeedError);
    expect(() => parseFeed(undefined as unknown as string)).toThrow(/empty/);
  });

  it("wraps malformed XML in PARSE_ERROR (both modes)", () => {
    for (const mode of ["strict", "lenient"] as const) {
      try {
        parseFeed("<rss><channel><![CDATA[ never closed", { mode });
      } catch (err) {
        expect(err).toBeInstanceOf(FeedError);
        expect((err as FeedError).code).toBe("PARSE_ERROR");
        continue;
      }
      expect.unreachable();
    }
  });

  it("rejects plain text as an unsupported format", () => {
    expect(() => parseFeed("just some text")).toThrow(/Unsupported/);
  });

  it("falls through invalid JSON to XML handling", () => {
    expect(() => parseFeed("{ not json")).toThrow(FeedError);
    expect(() => parseFeed('{"version":"nope"}')).toThrow(FeedError);
  });

  it("parses managingEditor and atom:link self from RSS", () => {
    const feed = parseFeed(
      `<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>T</title>
        <managingEditor>ed@example.com (Ed Itor)</managingEditor>
        <atom:link href="https://x.test/feed" rel="self"/></channel></rss>`,
    );
    expect(feed.author).toEqual({ name: "Ed Itor", email: "ed@example.com" });
    expect(feed.feedUrl).toBe("https://x.test/feed");

    const plain = parseFeed(
      `<rss><channel><title>T</title><managingEditor>just-name</managingEditor></channel></rss>`,
    );
    expect(plain.author).toEqual({ name: "just-name" });
  });

  it("handles Atom feeds with multiple authors and alternate links", () => {
    const feed = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><title>A</title>
      <entry><title>E</title>
        <link rel="alternate" href="https://a.test/e"/>
        <link rel="enclosure" href="https://a.test/e.mp3" type="audio/mpeg" length="10"/>
        <author><name>One</name></author><author><name>Two</name></author>
      </entry></feed>`);
    const [entry] = feed.items;
    expect(entry.link).toBe("https://a.test/e");
    expect(entry.author).toBe("One, Two");
    expect(entry.authors).toHaveLength(2);
    expect(entry.enclosure).toEqual({ url: "https://a.test/e.mp3", type: "audio/mpeg", length: 10 });
  });

  it("falls back to 'Untitled' and tolerates empty channels", () => {
    const feed = parseFeed(`<rss><channel><item><description>x</description></item></channel></rss>`);
    expect(feed.title).toBe("Untitled Feed");
    expect(feed.items[0].title).toBe("Untitled");

    const noChannel = parseFeed(`<rss version="2.0"></rss>`);
    expect(noChannel.items).toEqual([]);
  });

  it("includes raw nodes for RSS, Atom and JSON when requested", () => {
    expect(parseFeed(load("hn.rss.xml"), { includeRaw: true }).raw).toBeDefined();
    expect(parseFeed(load("github.atom.xml"), { includeRaw: true }).items[0].raw).toBeDefined();
    expect(parseFeed(load("sample.json"), { includeRaw: true }).items[0].raw).toBeDefined();
  });

  it("uses enclosure as image when it is an image", () => {
    const feed = parseFeed(
      `<rss><channel><title>T</title><item><title>I</title>
        <enclosure url="https://x.test/a.jpg" type="image/jpeg" length="5"/></item></channel></rss>`,
    );
    expect(feed.items[0].image).toBe("https://x.test/a.jpg");
  });

  it("uses media:content image when there is no thumbnail", () => {
    const feed = parseFeed(
      `<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><title>T</title><item><title>I</title>
        <media:content url="https://x.test/m.png" type="image/png"/></item></channel></rss>`,
    );
    expect(feed.items[0].image).toBe("https://x.test/m.png");
  });

  it("lenient mode handles RSS-like roots without atom signals", () => {
    const feed = parseFeed(
      `<?xml version="1.0"?><weird><title>W</title><item><title>One</title><pubDate>2026-01-01</pubDate></item></weird>`,
      { mode: "lenient" },
    );
    expect(feed.type).toBe("rss");
    expect(feed.items[0].title).toBe("One");
  });
});
