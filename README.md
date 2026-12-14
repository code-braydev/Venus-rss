# @braydev/venus-rss

[![npm](https://img.shields.io/npm/v/@braydev/venus-rss)](https://www.npmjs.com/package/@braydev/venus-rss)
[![CI](https://github.com/code-braydev/Venus-rss/actions/workflows/ci.yml/badge.svg)](https://github.com/code-braydev/Venus-rss/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **Fast, elegant, and universal RSS/Atom/JSON feed builder, parser, and discoverer with batch fetching support.**

Designed for Node.js, Bun, Deno, and browser/Edge runtimes. Independent, lightweight (~35 KB unminified), with zero HTTP dependencies and TypeScript-first types.

---

## ✨ Features

- **🚀 Universal & Independent**: Uses native `fetch` by default. No heavy HTTP client dependencies bundled.
- **⚡ Batch & Multi-Feed**: Fetch and parse multiple feeds in parallel with concurrency control (`concurrency`) and optional chronological merging (`merge: true`).
- **🧩 In-Memory Parser**: `parse()` parses RSS 2.0, RSS 0.9x/1.0 (RDF), Atom 1.0, and JSON Feed 1.1 with Media RSS, enclosures, and iTunes podcast tags.
- **🎨 Fluent Builder**: `build()` creates valid RSS 2.0, Atom 1.0, and JSON Feed with a clean chainable API.
- **🔍 Auto-Discovery**: `discover()` automatically detects `<link rel="alternate">` feed tags from HTML or directly from any website URL.
- **🛡️ Strict & Lenient Modes**: Parses valid feeds strictly or extracts best-effort data from broken/custom XML.
- **🪐 Venus Integration**: Plugs into `@braydev/venus` effortlessly if you want custom interceptors, proxies, or timeouts.

---

## 📦 Installation

```bash
npm install @braydev/venus-rss
# or
pnpm add @braydev/venus-rss
# or
bun add @braydev/venus-rss
```

---

## 🚀 Quick Start

### 1. Fetching a Feed (`getRss`)

```ts
import { getRss } from "@braydev/venus-rss";

// Fetch and parse a single feed
const feed = await getRss("https://news.ycombinator.com/rss");

console.log(feed.title);
for (const item of feed.items) {
  console.log(`- ${item.title} (${item.link})`);
}
```

---

### 2. Batch Fetching (multiple feeds in one call)

Fetch multiple feeds in parallel with controlled concurrency and error resilience:

```ts
import { getRss } from "@braydev/venus-rss";

const batch = await getRss([
  "https://blog.rust-lang.org/feed.xml",
  "https://v8.dev/blog/feed.xml",
  "https://news.ycombinator.com/rss",
], {
  concurrency: 5, // Max simultaneous connections
  merge: true,    // Merges all items into a single list sorted by date (newest first)
});

console.log(`Successfully loaded ${batch.feeds.length} feeds.`);
console.log(`Total merged items: ${batch.items?.length}`);

// Access merged items directly:
for (const item of batch.items ?? []) {
  console.log(`[${item.pubDate}] ${item.title}`);
}

// Or inspect individual results and errors:
for (const res of batch.results) {
  if (res.ok) {
    console.log(`✓ ${res.url}: ${res.data?.title}`);
  } else {
    console.error(`✗ ${res.url}: ${res.error?.message}`);
  }
}
```

---

### 3. Parsing in Memory (`parse` / `parseRss`)

When you already have XML or JSON in memory (from a local file, database, or API response):

```ts
import { parse } from "@braydev/venus-rss";

const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>My Feed</title>
    <item>
      <title>Article 1</title>
      <link>https://example.com/1</link>
      <description>Summary</description>
    </item>
  </channel>
</rss>`;

const feed = parse(xml);
console.log(feed.title); // "My Feed"
console.log(feed.items[0].title); // "Article 1"
```

#### Smart Media & Image Extraction
`@braydev/venus-rss` automatically inspects:
1. Enclosures (`<enclosure url="..." type="image/...">`)
2. Media RSS (`<media:thumbnail>` and `<media:content>`)
3. iTunes podcast image (`<itunes:image href="...">`)
4. Inline HTML (`<img src="...">` inside `<description>` or `<content:encoded>`)

And assigns the best image directly to `item.image`:
```ts
console.log(item.image); // "https://example.com/cover.jpg"
```

---

### 4. Building Feeds (`build` / `createFeed`)

Generate valid feeds in RSS 2.0, Atom 1.0, and JSON Feed 1.1:

```ts
import { build } from "@braydev/venus-rss";

const feed = build({
  title: "My Tech Blog",
  link: "https://myblog.com",
  description: "Web development and systems",
  language: "en-US",
  feedLinks: {
    rss: "https://myblog.com/rss.xml",
    atom: "https://myblog.com/atom.xml",
    json: "https://myblog.com/feed.json",
  },
  author: {
    name: "Brayan",
    email: "brayan@example.com",
  },
});

feed.addItem({
  title: "Announcing venus-rss",
  link: "https://myblog.com/posts/announcing-venus-rss",
  description: "A modern feed library for TypeScript",
  content: "<p>We are excited to share <b>venus-rss</b>!</p>",
  pubDate: new Date(),
  categories: ["TypeScript", "Open Source"],
  enclosure: {
    url: "https://myblog.com/episode1.mp3",
    type: "audio/mpeg",
    length: 1234567,
  },
});

// Export to any format:
const rssXml = feed.toRss();     // RSS 2.0
const atomXml = feed.toAtom();   // Atom 1.0
const jsonFeed = feed.toJson();  // JSON Feed 1.1
```

---

### 5. Feed Auto-Discovery (`discover`)

Find feed URLs automatically from a website or HTML string:

```ts
import { discover } from "@braydev/venus-rss";

// From a website URL:
const feeds = await discover("https://midu.dev");
// [
//   { title: "RSS Feed", url: "https://midu.dev/rss.xml", type: "rss" },
//   { title: "Atom Feed", url: "https://midu.dev/atom.xml", type: "atom" }
// ]

// Or from an HTML string (async, no request is made):
const localFeeds = await discover(htmlString, { baseUrl: "https://example.com" });

// Synchronous variant for HTML you already have:
import { discoverFromHtml } from "@braydev/venus-rss";
const sync = discoverFromHtml(htmlString, "https://example.com");
```

---

### 6. Using with `@braydev/venus`

`@braydev/venus-rss` has no HTTP client of its own (it uses native `fetch`). If you already use [`@braydev/venus`](https://github.com/code-braydev/Venus) (v3) for hooks, retries, default headers or metrics, plug it in with `venusFetcher`. It is duck-typed, so `@braydev/venus` is **not** a dependency of this package:

```ts
import { getRss, discover, venusFetcher } from "@braydev/venus-rss";
import { venus } from "@braydev/venus";

const fetcher = venusFetcher(venus);

const feed = await getRss("https://private-blog.com/feed.xml", { fetcher });
const feeds = await discover("https://private-blog.com", { fetcher });
```

With an independent client, use `createClient()` instead of `venus` (Venus v3 does not allow mixing both in one process):

```ts
import { createClient } from "@braydev/venus";

const api = createClient({ headers: { Authorization: "Bearer token" }, retry: 2 });
const feed = await getRss("https://private-blog.com/feed.xml", { fetcher: venusFetcher(api) });
```

> **`baseURL`:** a Venus scope with a `baseURL` only accepts relative paths. `getRss("/feed.xml", { fetcher })` works with it, but absolute URLs fail, and so does `discover()`, which needs an absolute URL to make a request. Use a scope without `baseURL` for those.

---

### 7. Error handling (`FeedError`)

Every failure throws a `FeedError` with a stable `code`. In batch mode, errors are collected in `errors` / `results` instead of thrown.

```ts
import { getRss, FeedError } from "@braydev/venus-rss";

try {
  await getRss("https://example.com/feed.xml", { timeout: 5000 });
} catch (err) {
  if (err instanceof FeedError) {
    console.error(err.code, err.status, err.url);
  }
}
```

| Code | When |
| --- | --- |
| `HTTP_ERROR` | Non-2xx response (`err.status` is set) |
| `TIMEOUT` | Request exceeded `timeout` (default **15000 ms**, `0` disables it) |
| `ABORTED` | The `signal` you passed was aborted |
| `NETWORK_ERROR` | The request failed (DNS, connection, no `fetch` available) |
| `EMPTY_BODY` | The response had no readable text |
| `PARSE_ERROR` | The XML could not be parsed |
| `UNSUPPORTED_FORMAT` | The document is not RSS, Atom, RDF or JSON Feed (`mode: "strict"`) |

---

### 8. Migrating from `@braydev/venus` 2.x `getRss`

RSS support was removed from `@braydev/venus` 3.0. Differences from the old helper:

| `@braydev/venus` 2.x | `@braydev/venus-rss` |
| --- | --- |
| Returned `{ ok, data, error, errorCode }`, never threw | Returns the feed and **throws** `FeedError` (use `try/catch`) |
| `rssMode: "lenient"` | `mode: "lenient"` |
| `feed.sourceType` | `feed.type` (`"rss" \| "atom" \| "json"`) |
| `VenusRssFeed` / `VenusRssItem` | `FeedChannel` / `FeedItem` |
| Only RSS 2.0 and Atom | Also RSS 1.0 (RDF) and JSON Feed, plus `build()` and `discover()` |

```diff
- const { data, ok } = await getRss("https://example.com/rss.xml");
- if (ok) console.log(data.items);
+ const feed = await getRss("https://example.com/rss.xml");
+ console.log(feed.items);
```

---

## 🤝 Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).

## 🔒 Security

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

---

## 📄 License

MIT © [braydev](https://github.com/code-braydev)
