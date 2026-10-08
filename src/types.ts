/**
 * Media content enclosure or attachment.
 */
export interface FeedMediaContent {
  url: string;
  type?: string;
  medium?: "image" | "video" | "audio" | string;
  width?: number;
  height?: number;
  fileSize?: number;
}

/**
 * Author information.
 */
export interface FeedAuthor {
  name: string;
  email?: string;
  url?: string;
}

/**
 * Category or tag.
 */
export interface FeedCategory {
  name: string;
  domain?: string;
}

/**
 * Normalized item/entry in a feed.
 */
export interface FeedItem {
  /** Title of the item. */
  title: string;
  /** Primary URL/link to the post. */
  link?: string;
  /** Unique identifier (GUID in RSS, ID in Atom). */
  id?: string;
  /** Short summary or excerpt. */
  description?: string;
  /** Full content (HTML or plain text). */
  content?: string;
  /** Published date. */
  pubDate?: Date | string;
  /** Updated/modified date. */
  updated?: Date | string;
  /** Author name or structured author. */
  author?: string | FeedAuthor;
  /** List of authors. */
  authors?: FeedAuthor[];
  /** Categories / tags. */
  categories?: string[];
  /** File enclosure (podcast audio, video, pdf, etc.). */
  enclosure?: {
    url: string;
    type?: string;
    length?: number;
  };
  /** Media RSS attachments (`media:content`, `media:thumbnail`). */
  media?: {
    content?: FeedMediaContent[];
    thumbnail?: { url: string; width?: number; height?: number }[];
  };
  /** Best-guess resolved featured image URL. */
  image?: string;
  /** Podcast / iTunes specific metadata (if present). */
  itunes?: {
    duration?: string | number;
    episode?: number;
    season?: number;
    episodeType?: "full" | "trailer" | "bonus" | string;
    explicit?: boolean;
    image?: string;
  };
  /** Raw unparsed node for custom extension access. */
  raw?: Record<string, unknown>;
}

/**
 * Normalized channel/feed metadata.
 */
export interface FeedChannel {
  /** Feed standard detected. */
  type: "rss" | "atom" | "json";
  /** Feed title. */
  title: string;
  /** Website link. */
  link?: string;
  /** Feed description or subtitle. */
  description?: string;
  /** Language (e.g. "en-US", "es-ES"). */
  language?: string;
  /** Copyright or rights. */
  copyright?: string;
  /** Feed logo / image URL. */
  image?: string;
  /** Icon / favicon URL. */
  icon?: string;
  /** Feed URL itself (Atom link rel="self"). */
  feedUrl?: string;
  /** Last build or update date. */
  updatedAt?: Date | string;
  /** Author of the feed. */
  author?: FeedAuthor;
  /** List of items/entries in the feed. */
  items: FeedItem[];
  /** Raw unparsed root object. */
  raw?: Record<string, unknown>;
}

/**
 * Parsing strictness.
 * - 'strict': Fails if the document is not recognized RSS/Atom/JSON feed.
 * - 'lenient': Attempts best-effort extraction from non-standard XML.
 */
export type ParseMode = "strict" | "lenient";

/**
 * Options for parsing feed content in memory.
 */
export interface ParseOptions {
  /** Mode: 'strict' (default) or 'lenient'. */
  mode?: ParseMode;
  /** Whether to attach the raw unparsed XML node objects to channel and items. */
  includeRaw?: boolean;
}

/**
 * Custom fetcher signature compatible with native fetch or Venus.
 */
export type CustomFetcher = (
  url: string,
  init?: RequestInit,
) => Promise<Response | { ok: boolean; status: number; text: () => Promise<string>; data?: unknown }>;

/**
 * Options for fetching feeds via network.
 */
export interface FetchFeedOptions extends ParseOptions {
  /** Custom HTTP headers to include with the request. */
  headers?: Record<string, string> | Headers;
  /** Request timeout in milliseconds (default: 15000). */
  timeout?: number;
  /** AbortSignal to cancel the request. */
  signal?: AbortSignal;
  /** Custom fetch implementation (e.g. Venus client or custom fetch). */
  fetcher?: CustomFetcher;
}

/**
 * Options for batch/multiple feed requests.
 */
export interface BatchFetchOptions extends FetchFeedOptions {
  /** Maximum number of concurrent network requests (default: 5). */
  concurrency?: number;
  /**
   * If true, merges all feed items from all feeds into a single consolidated list
   * sorted by publication date (descending, newest first).
   */
  merge?: boolean;
}

/**
 * Result of a single feed in a batch operation.
 */
export interface BatchFeedResult {
  url: string;
  ok: boolean;
  data: FeedChannel | null;
  error: Error | null;
}

/**
 * Combined result for multiple feed requests.
 */
export interface BatchResult {
  /** Array of all individual feed outcomes. */
  results: BatchFeedResult[];
  /** Convenience list of all successfully fetched feeds. */
  feeds: FeedChannel[];
  /** If `merge: true`, all items from all successful feeds sorted by date. */
  items?: FeedItem[];
  /** Any errors encountered during batch fetch. */
  errors: Array<{ url: string; error: Error }>;
}

/**
 * Feed link discovered from an HTML page.
 */
export interface DiscoveredFeed {
  title?: string;
  url: string;
  type: "rss" | "atom" | "json" | string;
}

/**
 * Input configuration for creating a feed with FeedBuilder.
 */
export interface FeedBuilderOptions {
  title: string;
  link: string;
  description: string;
  id?: string;
  language?: string;
  image?: string;
  favicon?: string;
  copyright?: string;
  updated?: Date;
  generator?: string;
  feedLinks?: {
    rss?: string;
    atom?: string;
    json?: string;
  };
  author?: FeedAuthor;
}

/**
 * Input item when adding to FeedBuilder.
 */
export interface FeedBuilderItem {
  title: string;
  link: string;
  description?: string;
  content?: string;
  id?: string;
  pubDate?: Date | string;
  updated?: Date | string;
  image?: string;
  author?: FeedAuthor | string;
  authors?: FeedAuthor[];
  categories?: string[];
  enclosure?: {
    url: string;
    type?: string;
    length?: number;
  };
}
