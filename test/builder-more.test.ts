import { describe, expect, it } from "vitest";
import { build, escapeXml, extractFirstImage, parseDate, parseFeed, toIso, toRfc822 } from "../src/index.js";

const base = { title: "T & <Co>", link: "https://x.test", description: "D" };
const date = new Date("2026-03-04T05:06:07Z");

const full = () =>
  build({ ...base, id: "urn:feed", generator: "custom-gen", updated: date })
    .addItems([
      {
        title: `Quotes "a" & 'b'`,
        link: "https://x.test/1",
        id: "guid-1",
        description: "Sum",
        content: "<p>tricky ]]> content</p>",
        pubDate: date,
        updated: new Date("2026-03-05T00:00:00Z"),
        image: "https://x.test/cover.jpg",
        author: { name: "Ann", email: "ann@x.test", url: "https://ann.test" },
        categories: ["a", "b"],
      },
      {
        title: "Podcast",
        link: "https://x.test/2",
        author: "Bob",
        enclosure: { url: "https://x.test/a.mp3", type: "audio/mpeg" },
      },
    ]);

describe("builder round-trips", () => {
  it("RSS 2.0 keeps title, guid, date, categories, enclosure and image", () => {
    const parsed = parseFeed(full().toRss());
    const [one, two] = parsed.items;

    expect(parsed.title).toBe("T & <Co>");
    expect(one.title).toBe(`Quotes "a" & 'b'`);
    expect(one.id).toBe("guid-1");
    expect(one.pubDate).toEqual(date);
    expect(one.categories).toEqual(["a", "b"]);
    expect(one.content).toBe("<p>tricky ]]> content</p>");
    expect(one.image).toBe("https://x.test/cover.jpg");
    expect(one.media?.content?.[0].medium).toBe("image");

    expect(two.author).toBe("Bob");
    expect(two.id).toBe("https://x.test/2");
    expect(two.enclosure).toEqual({ url: "https://x.test/a.mp3", type: "audio/mpeg", length: 0 });
  });

  it("RSS writes isPermaLink only when guid equals the link", () => {
    const xml = full().toRss();
    expect(xml).toContain('<guid isPermaLink="false">guid-1</guid>');
    expect(xml).toContain('<guid isPermaLink="true">https://x.test/2</guid>');
    expect(xml).toContain("<generator>custom-gen</generator>");
  });

  it("Atom keeps ids, dates, authors, categories, enclosure and image", () => {
    const parsed = parseFeed(full().toAtom());
    const [one, two] = parsed.items;

    expect(parsed.items).toHaveLength(2);
    expect(one.id).toBe("guid-1");
    expect(one.pubDate).toEqual(date);
    expect(one.updated).toEqual(new Date("2026-03-05T00:00:00Z"));
    expect(one.authors?.[0]).toEqual({ name: "Ann", email: "ann@x.test", url: "https://ann.test" });
    expect(one.categories).toEqual(["a", "b"]);
    expect(one.image).toBe("https://x.test/cover.jpg");
    expect(two.author).toBe("Bob");
    expect(two.enclosure?.url).toBe("https://x.test/a.mp3");
    expect(two.updated).toBeInstanceOf(Date);
  });

  it("Atom emits feed-level logo, icon, rights and both self-link fallbacks", () => {
    const xml = build({
      ...base,
      image: "https://x.test/logo.png",
      favicon: "https://x.test/fav.ico",
      copyright: "(c)",
      feedLinks: { rss: "https://x.test/rss" },
    }).toAtom();
    expect(xml).toContain("<logo>https://x.test/logo.png</logo>");
    expect(xml).toContain("<icon>https://x.test/fav.ico</icon>");
    expect(xml).toContain("<rights>(c)</rights>");
    expect(xml).toContain('rel="self" type="application/atom+xml"');
    expect(xml).toContain("<generator>@braydev/venus-rss</generator>");

    const parsed = parseFeed(xml);
    expect(parsed.icon).toBe("https://x.test/fav.ico");
    expect(parsed.image).toBe("https://x.test/logo.png");
    expect(parsed.feedUrl).toBe("https://x.test/rss");
  });

  it("JSON Feed keeps tags, dates, authors, attachments and image", () => {
    const json = full().toJsonFeed();
    const parsed = parseFeed(json);
    const [one, two] = parsed.items;

    expect(one.categories).toEqual(["a", "b"]);
    expect(one.pubDate).toEqual(date);
    expect(one.authors?.[0].name).toBe("Ann");
    expect(one.image).toBe("https://x.test/cover.jpg");
    expect(two.author).toBe("Bob");
    expect(two.enclosure?.type).toBe("audio/mpeg");
    expect(parseFeed(json, { includeRaw: true }).raw).toBeDefined();
  });

  it("RSS emits language, copyright, self link and channel image", () => {
    const xml = build({
      ...base,
      language: "en",
      copyright: "(c)",
      image: "https://x.test/logo.png",
      feedLinks: { atom: "https://x.test/atom" },
    }).toRss();
    expect(xml).toContain("<language>en</language>");
    expect(xml).toContain("<copyright>(c)</copyright>");
    expect(xml).toContain('<atom:link href="https://x.test/atom" rel="self"');
    expect(xml).toContain("<url>https://x.test/logo.png</url>");
  });

  it("ignores invalid item dates instead of emitting garbage", () => {
    const xml = build(base)
      .addItem({ title: "x", link: "https://x.test/x", pubDate: "not a date" })
      .toRss();
    expect(xml).not.toContain("<pubDate>");
  });

  it("supports the toJson / toRss aliases", () => {
    const feed = build({ ...base, updated: date });
    expect(feed.toRss()).toBe(feed.toRss2());
    expect(JSON.parse(feed.toJson()).title).toBe("T & <Co>");
  });
});

describe("utils", () => {
  it("escapeXml escapes all five entities and tolerates empty input", () => {
    expect(escapeXml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&apos;");
    expect(escapeXml(undefined)).toBe("");
    expect(escapeXml(null)).toBe("");
  });

  it("parseDate accepts Date, number and string; rejects the rest", () => {
    expect(parseDate(date)).toBe(date);
    expect(parseDate(date.getTime())).toEqual(date);
    expect(parseDate("2026-03-04T05:06:07Z")).toEqual(date);
    expect(parseDate(new Date("nope"))).toBeUndefined();
    expect(parseDate(Number.NaN)).toBeUndefined();
    expect(parseDate(1e20)).toBeUndefined();
    expect(parseDate("   ")).toBeUndefined();
    expect(parseDate("garbage")).toBeUndefined();
    expect(parseDate(undefined)).toBeUndefined();
    expect(parseDate({})).toBeUndefined();
  });

  it("formats dates for RSS and Atom", () => {
    expect(toRfc822(date)).toBe("Wed, 04 Mar 2026 05:06:07 GMT");
    expect(toIso(date)).toBe("2026-03-04T05:06:07.000Z");
    expect(toRfc822()).toMatch(/GMT$/);
    expect(toIso()).toMatch(/Z$/);
  });

  it("extractFirstImage finds the first <img> or nothing", () => {
    expect(extractFirstImage(`<p><img alt="x" src='https://x.test/a.png'></p>`)).toBe("https://x.test/a.png");
    expect(extractFirstImage("<p>none</p>")).toBeUndefined();
    expect(extractFirstImage(undefined)).toBeUndefined();
  });
});
