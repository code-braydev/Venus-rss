/**
 * @braydev/venus-rss: Fast, elegant and universal RSS/Atom/JSON feed builder,
 * parser, and discoverer with batch fetching support.
 */

// Fetcher (Single & Batch)
export { getRss, getMultipleRss, fetchFeed } from "./fetcher.js";

// Errors
export { FeedError } from "./errors.js";
export type { FeedErrorCode, FeedErrorOptions } from "./errors.js";

// Venus client adapter
export { venusFetcher } from "./venus.js";
export type { VenusLikeClient } from "./venus.js";

// Parser (In-memory)
export { parseFeed, parse, parseRss } from "./parser.js";

// Builder / Generator
export { build, createFeed, FeedBuilder } from "./builder.js";

// Discoverer
export {
  discoverFeeds,
  discover,
  discoverRss,
  discoverFromHtml,
} from "./discover.js";

// Utilities
export {
  parseDate,
  toRfc822,
  toIso,
  escapeXml,
  extractFirstImage,
} from "./utils.js";

// Types
export * from "./types.js";
