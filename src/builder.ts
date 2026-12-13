import type {
  FeedAuthor,
  FeedBuilderItem,
  FeedBuilderOptions,
} from "./types.js";
import { escapeXml, parseDate, toIso, toRfc822, wrapCdata } from "./utils.js";

/**
 * Fluent builder for generating RSS 2.0, Atom 1.0, and JSON Feed 1.1.
 */
export class FeedBuilder {
  private options: FeedBuilderOptions;
  private items: FeedBuilderItem[] = [];

  constructor(options: FeedBuilderOptions) {
    this.options = { ...options };
  }

  /**
   * Adds a single item to the feed.
   */
  public addItem(item: FeedBuilderItem): this {
    this.items.push(item);
    return this;
  }

  /**
   * Adds multiple items to the feed.
   */
  public addItems(items: FeedBuilderItem[]): this {
    this.items.push(...items);
    return this;
  }

  /**
   * Generates a valid RSS 2.0 XML string.
   */
  public toRss2(): string {
    const { title, link, description, language, copyright, image, feedLinks } = this.options;
    const updated = this.options.updated ?? new Date();
    const generator = this.options.generator ?? "@braydev/venus-rss";

    const lines: string[] = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">',
      "  <channel>",
      `    <title>${escapeXml(title)}</title>`,
      `    <link>${escapeXml(link)}</link>`,
      `    <description>${escapeXml(description)}</description>`,
      `    <lastBuildDate>${toRfc822(updated)}</lastBuildDate>`,
      `    <generator>${escapeXml(generator)}</generator>`,
    ];

    if (language) lines.push(`    <language>${escapeXml(language)}</language>`);
    if (copyright) lines.push(`    <copyright>${escapeXml(copyright)}</copyright>`);

    const selfLink = feedLinks?.rss ?? feedLinks?.atom;
    if (selfLink) {
      lines.push(`    <atom:link href="${escapeXml(selfLink)}" rel="self" type="application/rss+xml"/>`);
    }

    if (image) {
      lines.push("    <image>");
      lines.push(`      <url>${escapeXml(image)}</url>`);
      lines.push(`      <title>${escapeXml(title)}</title>`);
      lines.push(`      <link>${escapeXml(link)}</link>`);
      lines.push("    </image>");
    }

    for (const item of this.items) {
      lines.push("    <item>");
      lines.push(`      <title>${escapeXml(item.title)}</title>`);
      lines.push(`      <link>${escapeXml(item.link)}</link>`);
      
      const guid = item.id ?? item.link;
      const isPermaLink = guid === item.link;
      lines.push(`      <guid isPermaLink="${isPermaLink}">${escapeXml(guid)}</guid>`);

      if (item.pubDate) {
        const d = parseDate(item.pubDate);
        if (d) lines.push(`      <pubDate>${toRfc822(d)}</pubDate>`);
      }

      if (item.description) {
        lines.push(`      <description>${escapeXml(item.description)}</description>`);
      }

      if (item.content) {
        lines.push(`      <content:encoded>${wrapCdata(item.content)}</content:encoded>`);
      }

      const authorName = typeof item.author === "string" ? item.author : item.author?.name;
      if (authorName) {
        lines.push(`      <dc:creator>${escapeXml(authorName)}</dc:creator>`);
      }

      if (item.categories) {
        for (const cat of item.categories) {
          lines.push(`      <category>${escapeXml(cat)}</category>`);
        }
      }

      if (item.enclosure?.url) {
        const encType = item.enclosure.type ?? "application/octet-stream";
        const encLen = item.enclosure.length ?? 0;
        lines.push(`      <enclosure url="${escapeXml(item.enclosure.url)}" length="${encLen}" type="${escapeXml(encType)}"/>`);
      }

      if (item.image) {
        lines.push(`      <media:content url="${escapeXml(item.image)}" medium="image"/>`);
      }

      lines.push("    </item>");
    }

    lines.push("  </channel>");
    lines.push("</rss>");
    return lines.join("\n");
  }

  /**
   * Generates a valid Atom 1.0 XML string.
   */
  public toAtom(): string {
    const { title, link, description, id, copyright, image, favicon, feedLinks, author } = this.options;
    const feedId = id ?? link;
    const updated = this.options.updated ?? new Date();
    const generator = this.options.generator ?? "@braydev/venus-rss";

    const lines: string[] = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<feed xmlns="http://www.w3.org/2005/Atom">',
      `  <title>${escapeXml(title)}</title>`,
      `  <link href="${escapeXml(link)}" rel="alternate"/>`,
      `  <id>${escapeXml(feedId)}</id>`,
      `  <updated>${toIso(updated)}</updated>`,
      `  <generator>${escapeXml(generator)}</generator>`,
    ];

    const selfLink = feedLinks?.atom ?? feedLinks?.rss;
    if (selfLink) {
      lines.push(`  <link href="${escapeXml(selfLink)}" rel="self" type="application/atom+xml"/>`);
    }

    if (description) lines.push(`  <subtitle>${escapeXml(description)}</subtitle>`);
    if (image) lines.push(`  <logo>${escapeXml(image)}</logo>`);
    if (favicon) lines.push(`  <icon>${escapeXml(favicon)}</icon>`);
    if (copyright) lines.push(`  <rights>${escapeXml(copyright)}</rights>`);

    if (author) {
      lines.push("  <author>");
      lines.push(`    <name>${escapeXml(author.name)}</name>`);
      if (author.email) lines.push(`    <email>${escapeXml(author.email)}</email>`);
      if (author.url) lines.push(`    <uri>${escapeXml(author.url)}</uri>`);
      lines.push("  </author>");
    }

    for (const item of this.items) {
      const entryId = item.id ?? item.link;
      const pubDate = parseDate(item.pubDate);
      const updatedDate = parseDate(item.updated) ?? pubDate ?? new Date();

      lines.push("  <entry>");
      lines.push(`    <title>${escapeXml(item.title)}</title>`);
      lines.push(`    <link href="${escapeXml(item.link)}"/>`);
      lines.push(`    <id>${escapeXml(entryId)}</id>`);
      lines.push(`    <updated>${toIso(updatedDate)}</updated>`);

      if (pubDate) {
        lines.push(`    <published>${toIso(pubDate)}</published>`);
      }

      if (item.description) {
        lines.push(`    <summary>${escapeXml(item.description)}</summary>`);
      }

      if (item.content) {
        lines.push(`    <content type="html">${wrapCdata(item.content)}</content>`);
      }

      const itemAuthor = typeof item.author === "string" ? { name: item.author } : item.author;
      if (itemAuthor) {
        lines.push("    <author>");
        lines.push(`      <name>${escapeXml(itemAuthor.name)}</name>`);
        if (itemAuthor.email) lines.push(`      <email>${escapeXml(itemAuthor.email)}</email>`);
        if (itemAuthor.url) lines.push(`      <uri>${escapeXml(itemAuthor.url)}</uri>`);
        lines.push("    </author>");
      }

      if (item.categories) {
        for (const cat of item.categories) {
          lines.push(`    <category term="${escapeXml(cat)}"/>`);
        }
      }

      if (item.enclosure?.url) {
        const encType = item.enclosure.type ?? "application/octet-stream";
        const encLen = item.enclosure.length ? ` length="${item.enclosure.length}"` : "";
        lines.push(`    <link rel="enclosure" href="${escapeXml(item.enclosure.url)}" type="${escapeXml(encType)}"${encLen}/>`);
      }

      if (item.image && !item.enclosure?.url) {
        lines.push(`    <link rel="enclosure" href="${escapeXml(item.image)}" type="image/*"/>`);
      }

      lines.push("  </entry>");
    }

    lines.push("</feed>");
    return lines.join("\n");
  }

  /**
   * Generates a valid JSON Feed 1.1 JSON string.
   */
  public toJsonFeed(): string {
    const { title, link, description, image, favicon, feedLinks, author } = this.options;

    const feedAuthors: FeedAuthor[] = [];
    if (author) feedAuthors.push(author);

    const jsonFeed: Record<string, unknown> = {
      version: "https://jsonfeed.org/version/1.1",
      title,
      home_page_url: link,
      feed_url: feedLinks?.json,
      description,
      icon: image,
      favicon,
      authors: feedAuthors.length > 0 ? feedAuthors : undefined,
      items: this.items.map((item) => {
        const pubDate = parseDate(item.pubDate);
        const updatedDate = parseDate(item.updated);
        const itemAuthor = typeof item.author === "string" ? { name: item.author } : item.author;

        return {
          id: item.id ?? item.link,
          url: item.link,
          title: item.title,
          content_html: item.content,
          summary: item.description,
          image: item.image,
          date_published: pubDate ? pubDate.toISOString() : undefined,
          date_modified: updatedDate ? updatedDate.toISOString() : undefined,
          authors: itemAuthor ? [itemAuthor] : undefined,
          tags: item.categories,
          attachments: item.enclosure?.url
            ? [
                {
                  url: item.enclosure.url,
                  mime_type: item.enclosure.type ?? "application/octet-stream",
                  size_in_bytes: item.enclosure.length,
                },
              ]
            : undefined,
        };
      }),
    };

    return JSON.stringify(jsonFeed, null, 2);
  }

  /** Alias for toRss2() */
  public toRss(): string {
    return this.toRss2();
  }

  /** Alias for toJsonFeed() */
  public toJson(): string {
    return this.toJsonFeed();
  }
}

/**
 * Creates and initializes a new FeedBuilder instance.
 */
export function build(options: FeedBuilderOptions): FeedBuilder {
  return new FeedBuilder(options);
}

/** Alias for build */
export const createFeed = build;
