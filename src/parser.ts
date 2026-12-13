import { XMLParser } from "fast-xml-parser";
import { FeedError } from "./errors.js";
import type {
  FeedAuthor,
  FeedChannel,
  FeedItem,
  FeedMediaContent,
  ParseOptions,
} from "./types.js";
import { extractFirstImage, parseDate } from "./utils.js";

type XmlNode = Record<string, unknown>;

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown): string | undefined {
  if (value == null) {
    return undefined;
  }

  if (typeof value === "string") {
    const normalized = value.trim();
    return normalized.length > 0 ? normalized : undefined;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (typeof value === "object") {
    const node = value as XmlNode;
    const candidates = ["#text", "#cdata", "@_href", "href"];

    for (const key of candidates) {
      const candidate = textOf(node[key]);
      if (candidate) {
        return candidate;
      }
    }
  }

  return undefined;
}

function attrOf(value: unknown, name: string): string | undefined {
  if (value && typeof value === "object") {
    return textOf((value as XmlNode)[`@_${name}`]);
  }
  return undefined;
}

function numberAttr(value: unknown, name: string = "length"): number | undefined {
  const raw = attrOf(value, name);
  if (raw == null) {
    return undefined;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function categoriesOf(node: XmlNode): string[] | undefined {
  const list = asArray(node.category)
    .map((category) => textOf((category as XmlNode)?.["@_term"] ?? category))
    .filter((value): value is string => Boolean(value));
  return list.length > 0 ? list : undefined;
}

function dateOf(raw: string | undefined): Date | string | undefined {
  return parseDate(raw) ?? raw;
}

function authorOf(value: unknown): FeedAuthor | undefined {
  const name = textOf((value as XmlNode | undefined)?.name ?? value);
  if (!name) return undefined;
  const node = (typeof value === "object" && value ? value : {}) as XmlNode;
  return {
    name,
    email: textOf(node.email),
    url: textOf(node.uri),
  };
}

function atomAuthors(node: XmlNode): FeedAuthor[] | undefined {
  const list = asArray(node.author)
    .map(authorOf)
    .filter((a): a is FeedAuthor => Boolean(a));
  return list.length > 0 ? list : undefined;
}

function atomRelLink(node: XmlNode, rel: string, key = "link"): string | undefined {
  const match = asArray(node[key]).find(
    (link) => link && typeof link === "object" && attrOf(link, "rel") === rel,
  );
  return match ? attrOf(match, "href") : undefined;
}

function rssChannelAuthor(channel: XmlNode): FeedAuthor | undefined {
  const name = textOf(channel["itunes:author"]);
  if (name) return { name };
  const editor = textOf(channel.managingEditor);
  if (!editor) return undefined;
  // "email@host (Name)" is the RSS 2.0 convention.
  const match = editor.match(/^(.*?)\s*\((.+)\)$/);
  return match ? { name: match[2], email: match[1] || undefined } : { name: editor };
}

function parseEnclosure(node: XmlNode): FeedItem["enclosure"] {
  const enclosure = node.enclosure;
  if (enclosure == null) {
    return undefined;
  }

  const entry = asArray(enclosure)[0];
  const url = attrOf(entry, "url") ?? textOf((entry as XmlNode)?.url);
  if (!url) {
    return undefined;
  }

  return {
    url,
    type: attrOf(entry, "type"),
    length: numberAttr(entry, "length"),
  };
}

function parseAtomEnclosure(node: XmlNode): FeedItem["enclosure"] {
  for (const link of asArray(node.link)) {
    if (!link || typeof link !== "object") {
      continue;
    }
    const href = attrOf(link, "href");
    if (!href) {
      continue;
    }
    const rel = attrOf(link, "rel");
    const type = attrOf(link, "type");
    if (rel === "enclosure" || (type && (type.startsWith("image/") || type.startsWith("audio/") || type.startsWith("video/")))) {
      return { url: href, type, length: numberAttr(link, "length") };
    }
  }
  return undefined;
}

function parseMedia(node: XmlNode): FeedItem["media"] {
  const content: FeedMediaContent[] = [];
  for (const entry of asArray(node["media:content"])) {
    const url = attrOf(entry, "url");
    if (url) {
      content.push({
        url,
        type: attrOf(entry, "type"),
        medium: attrOf(entry, "medium"),
        width: numberAttr(entry, "width"),
        height: numberAttr(entry, "height"),
        fileSize: numberAttr(entry, "fileSize"),
      });
    }
  }

  const thumbnail: { url: string; width?: number; height?: number }[] = [];
  for (const entry of asArray(node["media:thumbnail"])) {
    const url = attrOf(entry, "url");
    if (url) {
      thumbnail.push({
        url,
        width: numberAttr(entry, "width"),
        height: numberAttr(entry, "height"),
      });
    }
  }

  if (content.length === 0 && thumbnail.length === 0) {
    return undefined;
  }

  return {
    ...(content.length > 0 ? { content } : {}),
    ...(thumbnail.length > 0 ? { thumbnail } : {}),
  };
}

function parseItunes(node: XmlNode): FeedItem["itunes"] {
  const duration = textOf(node["itunes:duration"]);
  const episodeStr = textOf(node["itunes:episode"]);
  const seasonStr = textOf(node["itunes:season"]);
  const episodeType = textOf(node["itunes:episodeType"]) as FeedItem["itunes"] extends { episodeType?: infer T } ? T : undefined;
  const explicitRaw = textOf(node["itunes:explicit"]);
  const image = attrOf(node["itunes:image"], "href") ?? textOf((node["itunes:image"] as XmlNode)?.url);

  const episode = episodeStr ? parseInt(episodeStr, 10) : undefined;
  const season = seasonStr ? parseInt(seasonStr, 10) : undefined;
  const explicit = explicitRaw ? ["yes", "true", "explicit"].includes(explicitRaw.toLowerCase()) : undefined;

  if (!duration && !episode && !season && !episodeType && explicit === undefined && !image) {
    return undefined;
  }

  return {
    duration,
    episode: Number.isFinite(episode) ? episode : undefined,
    season: Number.isFinite(season) ? season : undefined,
    episodeType,
    explicit,
    image,
  };
}

function resolveItemImage(parts: {
  description?: string;
  content?: string;
  enclosure?: FeedItem["enclosure"];
  media?: FeedItem["media"];
  itunes?: FeedItem["itunes"];
}): string | undefined {
  if (parts.enclosure && (!parts.enclosure.type || parts.enclosure.type.startsWith("image/"))) {
    return parts.enclosure.url;
  }

  const thumbnail = parts.media?.thumbnail?.[0]?.url;
  if (thumbnail) {
    return thumbnail;
  }

  const mediaImage = parts.media?.content?.find(
    (entry) => !entry.type || entry.type.startsWith("image/"),
  )?.url;
  if (mediaImage) {
    return mediaImage;
  }

  if (parts.itunes?.image) {
    return parts.itunes.image;
  }

  return (
    extractFirstImage(parts.content) ?? extractFirstImage(parts.description)
  );
}

function atomLinkOf(node: XmlNode): string | undefined {
  const links = asArray(node.link).filter(
    (link) => link && typeof link === "object",
  );
  if (links.length === 0) {
    return undefined;
  }

  const alternate = links.find((link) => {
    const rel = attrOf(link, "rel");
    return rel === "alternate" || rel == null;
  });

  return attrOf(alternate ?? links[0], "href");
}

function parseRssItems(channel: XmlNode, includeRaw?: boolean): FeedItem[] {
  return asArray(channel.item).map((entry) => {
    const node = (entry ?? {}) as XmlNode;
    const description = textOf(node.description);
    const content = textOf(node["content:encoded"]) ?? textOf(node.content);
    const enclosure = parseEnclosure(node);
    const media = parseMedia(node);
    const itunes = parseItunes(node);
    const pubDate = dateOf(textOf(node.pubDate) ?? textOf(node["dc:date"]));

    return {
      title: textOf(node.title) ?? "Untitled",
      link: textOf(node.link),
      id: textOf(node.guid) ?? textOf(node.link),
      description,
      content,
      pubDate,
      author: textOf(node.author) ?? textOf(node["dc:creator"]) ?? textOf(node["itunes:author"]),
      categories: categoriesOf(node),
      enclosure,
      media,
      itunes,
      image: resolveItemImage({ description, content, enclosure, media, itunes }),
      ...(includeRaw ? { raw: node } : {}),
    };
  });
}

function parseAtomItems(feed: XmlNode, includeRaw?: boolean): FeedItem[] {
  return asArray(feed.entry).map((entry) => {
    const node = (entry ?? {}) as XmlNode;
    const description = textOf(node.summary);
    const content = textOf(node.content);
    const enclosure = parseAtomEnclosure(node) ?? parseEnclosure(node);
    const media = parseMedia(node);
    const itunes = parseItunes(node);
    const rawUpdated = textOf(node.updated);
    const rawPublished = textOf(node.published);
    const pubDate = dateOf(rawPublished ?? rawUpdated);
    const updated = dateOf(rawUpdated);
    const authors = atomAuthors(node);

    return {
      title: textOf(node.title) ?? "Untitled",
      link: atomLinkOf(node),
      id: textOf(node.id),
      description,
      content,
      pubDate,
      updated,
      author: authors?.map((a) => a.name).join(", "),
      authors,
      categories: categoriesOf(node),
      enclosure,
      media,
      itunes,
      image: resolveItemImage({ description, content, enclosure, media, itunes }),
      ...(includeRaw ? { raw: node } : {}),
    };
  });
}

function flattenItemsFromUnknown(node: XmlNode, includeRaw?: boolean): FeedItem[] {
  const itemCandidates = asArray(node.item);
  const entryCandidates = asArray(node.entry);
  const rawItems = itemCandidates.length > 0 ? itemCandidates : entryCandidates;

  return rawItems.map((entry) => {
    const item = (entry ?? {}) as XmlNode;
    const description = textOf(item.description) ?? textOf(item.summary);
    const content = textOf(item["content:encoded"]) ?? textOf(item.content);
    const enclosure = parseEnclosure(item) ?? parseAtomEnclosure(item);
    const media = parseMedia(item);
    const itunes = parseItunes(item);
    const rawDate = textOf(item.pubDate) ?? textOf(item.updated) ?? textOf(item.published);
    const pubDate = dateOf(rawDate);

    return {
      title: textOf(item.title) ?? "Untitled",
      link: textOf(item.link) ?? atomLinkOf(item),
      id: textOf(item.guid) ?? textOf(item.id) ?? textOf(item.link),
      description,
      content,
      pubDate,
      author: textOf(item.author) ?? textOf(item["dc:creator"]),
      categories: categoriesOf(item),
      enclosure,
      media,
      itunes,
      image: resolveItemImage({ description, content, enclosure, media, itunes }),
      ...(includeRaw ? { raw: item } : {}),
    };
  });
}

function findBestRoot(document: XmlNode): XmlNode {
  if (document.rss) {
    const rss = document.rss as XmlNode;
    return ((rss.channel as XmlNode | undefined) ?? rss) as XmlNode;
  }

  if (document.feed) {
    return document.feed as XmlNode;
  }

  if (document["rdf:RDF"]) {
    const rdf = document["rdf:RDF"] as XmlNode;
    return ((rdf.channel as XmlNode | undefined) ?? rdf) as XmlNode;
  }

  // Skip the XML declaration / processing instructions (keys starting with "?").
  const firstObject = Object.entries(document).find(
    ([key, value]) => !key.startsWith("?") && value && typeof value === "object",
  )?.[1];

  return (firstObject as XmlNode | undefined) ?? document;
}

function parseLenientFeed(document: XmlNode, includeRaw?: boolean): FeedChannel {
  const root = findBestRoot(document);
  const items = flattenItemsFromUnknown(root, includeRaw);
  const hasAtomSignals = Boolean(root.entry || root.updated || root.subtitle);
  const rawDate = textOf(root.lastBuildDate) ?? textOf(root.updated) ?? textOf(root.pubDate);

  return {
    type: hasAtomSignals ? "atom" : "rss",
    title: textOf(root.title) ?? "Untitled Feed",
    description: textOf(root.description) ?? textOf(root.subtitle),
    link: textOf(root.link),
    language: textOf(root.language) ?? textOf(root["@_xml:lang"]),
    updatedAt: parseDate(rawDate) ?? rawDate,
    image: textOf((root.image as XmlNode | undefined)?.url) ?? textOf(root.logo),
    items,
    ...(includeRaw ? { raw: document } : {}),
  };
}

function parseJsonFeed(content: string, includeRaw?: boolean): FeedChannel | null {
  try {
    const json = JSON.parse(content);
    if (!json || typeof json !== "object" || !json.version?.startsWith("https://jsonfeed.org/version/")) {
      return null;
    }

    const items: FeedItem[] = (Array.isArray(json.items) ? json.items : []).map(
      (item: Record<string, unknown>) => {
        const rawDate = typeof item.date_published === "string" ? item.date_published : undefined;
        const rawModified = typeof item.date_modified === "string" ? item.date_modified : undefined;

        let enclosure: FeedItem["enclosure"];
        if (Array.isArray(item.attachments) && item.attachments.length > 0) {
          const first = item.attachments[0];
          if (first && typeof first === "object" && typeof first.url === "string") {
            enclosure = {
              url: first.url,
              type: typeof first.mime_type === "string" ? first.mime_type : undefined,
              length: typeof first.size_in_bytes === "number" ? first.size_in_bytes : undefined,
            };
          }
        }

        const rawAuthors: unknown[] = Array.isArray(item.authors)
          ? item.authors
          : item.author
            ? [item.author]
            : [];
        const authors: FeedAuthor[] = rawAuthors
          .filter((a): a is { name: string; url?: string } => typeof (a as { name?: unknown })?.name === "string")
          .map((a) => ({ name: a.name, url: typeof a.url === "string" ? a.url : undefined }));

        return {
          title: typeof item.title === "string" ? item.title : "Untitled",
          link: typeof item.url === "string" ? item.url : undefined,
          id: typeof item.id === "string" || typeof item.id === "number" ? String(item.id) : undefined,
          description: typeof item.summary === "string" ? item.summary : undefined,
          content: typeof item.content_html === "string" ? item.content_html : (typeof item.content_text === "string" ? item.content_text : undefined),
          pubDate: parseDate(rawDate) ?? rawDate,
          updated: parseDate(rawModified) ?? rawModified,
          author: authors.length > 0 ? authors.map((a) => a.name).join(", ") : undefined,
          authors: authors.length > 0 ? authors : undefined,
          image: typeof item.image === "string" ? item.image : (typeof item.banner_image === "string" ? item.banner_image : undefined),
          categories: Array.isArray(item.tags) ? item.tags.filter((t): t is string => typeof t === "string") : undefined,
          enclosure,
          ...(includeRaw ? { raw: item } : {}),
        };
      },
    );

    return {
      type: "json",
      title: typeof json.title === "string" ? json.title : "Untitled Feed",
      link: typeof json.home_page_url === "string" ? json.home_page_url : undefined,
      description: typeof json.description === "string" ? json.description : undefined,
      image: typeof json.icon === "string" ? json.icon : (typeof json.favicon === "string" ? json.favicon : undefined),
      feedUrl: typeof json.feed_url === "string" ? json.feed_url : undefined,
      items,
      ...(includeRaw ? { raw: json } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Parses an RSS, Atom, RDF or JSON Feed XML/JSON string into a normalized FeedChannel.
 */
export function parseFeed(content: string, options: ParseOptions = {}): FeedChannel {
  if (typeof content !== "string" || !content.trim()) {
    throw new FeedError("EMPTY_BODY", "Invalid feed: content is empty or not a string.");
  }

  const mode = options.mode ?? "strict";
  const trimmed = content.trim();

  // 1. Try JSON Feed if it starts with '{'
  if (trimmed.startsWith("{")) {
    const jsonResult = parseJsonFeed(trimmed, options.includeRaw);
    if (jsonResult) {
      return jsonResult;
    }
  }

  // 2. Parse XML
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
    parseTagValue: false,
    htmlEntities: true,
  });

  let document: XmlNode;
  try {
    document = parser.parse(content) as XmlNode;
  } catch (err) {
    throw new FeedError(
      "PARSE_ERROR",
      `Failed to parse XML: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }

  if (!document || typeof document !== "object") {
    throw new FeedError("PARSE_ERROR", "Invalid feed: parsed XML document is empty.");
  }

  // 3. RSS 2.0 / 0.9x
  if (document.rss) {
    const channel = ((document.rss as XmlNode).channel ?? {}) as XmlNode;
    const rawDate = textOf(channel.lastBuildDate) ?? textOf(channel.pubDate);

    return {
      type: "rss",
      title: textOf(channel.title) ?? "Untitled Feed",
      description: textOf(channel.description),
      link: textOf(channel.link),
      language: textOf(channel.language),
      copyright: textOf(channel.copyright),
      updatedAt: dateOf(rawDate),
      image:
        textOf(((channel.image as XmlNode) ?? {}).url) ??
        attrOf(channel["itunes:image"], "href"),
      feedUrl: atomRelLink(channel, "self", "atom:link"),
      author: rssChannelAuthor(channel),
      items: parseRssItems(channel, options.includeRaw),
      ...(options.includeRaw ? { raw: document } : {}),
    };
  }

  // 4. RDF (RSS 1.0)
  if (document["rdf:RDF"]) {
    const rdf = document["rdf:RDF"] as XmlNode;
    const channel = ((rdf.channel as XmlNode | undefined) ?? {}) as XmlNode;
    const rawDate = textOf(channel["dc:date"]);

    return {
      type: "rss",
      title: textOf(channel.title) ?? "Untitled Feed",
      description: textOf(channel.description),
      link: textOf(channel.link),
      updatedAt: dateOf(rawDate),
      items: parseRssItems(rdf, options.includeRaw),
      ...(options.includeRaw ? { raw: document } : {}),
    };
  }

  // 5. Atom 1.0
  if (document.feed) {
    const feed = document.feed as XmlNode;
    const rawUpdated = textOf(feed.updated);

    return {
      type: "atom",
      title: textOf(feed.title) ?? "Untitled Feed",
      description: textOf(feed.subtitle),
      link: atomLinkOf(feed),
      language: textOf(feed["@_xml:lang"]),
      copyright: textOf(feed.rights),
      updatedAt: dateOf(rawUpdated),
      image: textOf(feed.logo),
      icon: textOf(feed.icon),
      feedUrl: atomRelLink(feed, "self"),
      author: atomAuthors(feed)?.[0],
      items: parseAtomItems(feed, options.includeRaw),
      ...(options.includeRaw ? { raw: document } : {}),
    };
  }

  // 6. Lenient fallback
  if (mode === "lenient") {
    return parseLenientFeed(document, options.includeRaw);
  }

  throw new FeedError("UNSUPPORTED_FORMAT", "Unsupported feed format. Expected valid RSS, Atom, RDF or JSON Feed.");
}

/** Alias for parseFeed */
export const parse = parseFeed;
/** Alias for parseFeed */
export const parseRss = parseFeed;
