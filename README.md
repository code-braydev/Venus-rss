# 🪐 Venus RSS

[![npm](https://img.shields.io/npm/v/@braydev/venus-rss)](https://www.npmjs.com/package/@braydev/venus-rss)
[![CI](https://github.com/code-braydev/Venus-rss/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/code-braydev/Venus-rss/actions/workflows/ci.yml)
[![types](https://img.shields.io/npm/types/@braydev/venus-rss)](https://www.npmjs.com/package/@braydev/venus-rss)
[![node](https://img.shields.io/node/v/@braydev/venus-rss)](package.json)
[![license](https://img.shields.io/npm/l/@braydev/venus-rss)](LICENSE)

**[Website and docs](https://venusrss.braydev.xyz)** · **[Changelog](CHANGELOG.md)** · **[Contributing](CONTRIBUTING.md)** · **[Venus HTTP client](https://github.com/code-braydev/Venus)**

> **EN:** Read, build and discover RSS, Atom and JSON feeds with one small, typed API.
>
> **ES:** Lee, genera y descubre feeds RSS, Atom y JSON con una API pequeña y tipada.

A personal tool shared in case it is useful to someone else. It works with Node.js 18+ and any runtime with a standard `fetch`, ships ESM and CommonJS, and has a single dependency ([`fast-xml-parser`](https://github.com/NaturalIntelligence/fast-xml-parser)).

## Contents

- [Features](#features)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Fetching feeds](#fetching-feeds)
- [Parsing](#parsing)
- [Building feeds](#building-feeds)
- [Discovering feeds](#discovering-feeds)
- [Error handling](#error-handling)
- [Using with Venus](#using-with-venus)
- [Security notes](#security-notes)
- [Migrating from Venus 2.x](#migrating-from-venus-2x)

## Features

| | |
| --- | --- |
| **Read** | RSS 2.0, RSS 0.9x, RSS 1.0 (RDF), Atom 1.0 and JSON Feed, normalized to one shape |
| **Batch** | Many feeds in parallel, with a concurrency limit and optional merge by date |
| **Build** | RSS 2.0, Atom 1.0 and JSON Feed 1.1 from the same data |
| **Discover** | Find the feeds a web page declares |
| **Media** | Enclosures, Media RSS, iTunes podcast tags and a resolved `item.image` |
| **Errors** | One `FeedError` class with stable codes |

## Installation

```bash
npm install @braydev/venus-rss
# pnpm add @braydev/venus-rss
# bun add @braydev/venus-rss
```

## Quick start

```ts
import { getRss } from "@braydev/venus-rss";

const feed = await getRss("https://news.ycombinator.com/rss");

console.log(feed.title);
for (const item of feed.items) {
  console.log(`- ${item.title} (${item.link})`);
}
```

CommonJS works too:

```js
const { getRss } = require("@braydev/venus-rss");
```

## Fetching feeds

Pass an array to fetch several feeds in one call. A failing feed does not break the others.

```ts
import { getRss } from "@braydev/venus-rss";

const batch = await getRss(
  ["https://blog.rust-lang.org/feed.xml", "https://v8.dev/blog.atom"],
  { concurrency: 5, merge: true },
);

// All items from the successful feeds, newest first.
for (const item of batch.items ?? []) {
  console.log(item.pubDate, item.title);
}

// Outcome of each URL.
for (const result of batch.results) {
  console.log(result.url, result.ok ? result.data?.title : result.error?.message);
}
```

### Options

| Option | Default | Description |
| --- | --- | --- |
| `timeout` | `15000` | Milliseconds per request. `0` disables it |
| `signal` | | `AbortSignal` to cancel the request |
| `headers` | | Extra request headers |
| `fetcher` | native `fetch` | Custom transport, for example [Venus](#using-with-venus) |
| `mode` | `"strict"` | `"lenient"` extracts what it can from non-standard XML |
| `includeRaw` | `false` | Keep the raw parsed nodes in `raw` |
| `concurrency` | `5` | Parallel requests (arrays only) |
| `merge` | `false` | Return all items sorted by date in `items` (arrays only) |

## Parsing

Use `parse()` when you already have the XML or JSON in memory.

```ts
import { parse } from "@braydev/venus-rss";

const feed = parse(`<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>My Feed</title>
    <item>
      <title>Article 1</title>
      <link>https://example.com/1</link>
    </item>
  </channel>
</rss>`);

console.log(feed.type); // "rss"
console.log(feed.items[0].title); // "Article 1"
```

`item.image` is filled with the first image found in: the enclosure, Media RSS (`media:thumbnail`, `media:content`), the iTunes image, or an `<img>` in the content or description.

## Building feeds

Describe the feed once and export it in any of the three formats.

```ts
import { build } from "@braydev/venus-rss";

const feed = build({
  title: "My Tech Blog",
  link: "https://example.com",
  description: "Web development and systems",
  language: "en-US",
  feedLinks: {
    rss: "https://example.com/rss.xml",
    atom: "https://example.com/atom.xml",
    json: "https://example.com/feed.json",
  },
  author: { name: "Jane Doe", email: "jane@example.com" },
});

feed.addItem({
  title: "Hello, feeds",
  link: "https://example.com/posts/hello-feeds",
  description: "A first post",
  content: "<p>Hello <b>world</b></p>",
  pubDate: new Date(),
  categories: ["TypeScript"],
});

const rss = feed.toRss(); // RSS 2.0
const atom = feed.toAtom(); // Atom 1.0
const json = feed.toJson(); // JSON Feed 1.1
```

## Discovering feeds

`discover()` reads the `<link rel="alternate">` tags of a page.

```ts
import { discover, discoverFromHtml } from "@braydev/venus-rss";

// From a URL (makes a request).
const feeds = await discover("https://example.com/blog");
// [{ title: "Posts", url: "https://example.com/rss.xml", type: "rss" }]

// From HTML you already have (no request).
const html = `<link rel="alternate" type="application/atom+xml" href="/atom.xml">`;
const local = discoverFromHtml(html, "https://example.com");
```

## Error handling

Single requests throw a `FeedError`. In batch mode errors are collected in `errors` and `results`.

```ts
import { FeedError, getRss } from "@braydev/venus-rss";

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
| `TIMEOUT` | The request exceeded `timeout` |
| `ABORTED` | The `signal` you passed was aborted |
| `NETWORK_ERROR` | DNS or connection failure, or no `fetch` available |
| `EMPTY_BODY` | The response had no readable text |
| `PARSE_ERROR` | The XML could not be parsed |
| `UNSUPPORTED_FORMAT` | Not an RSS, Atom, RDF or JSON feed (`mode: "strict"`) |

## Using with Venus

The library uses native `fetch`. If you already use [`@braydev/venus`](https://github.com/code-braydev/Venus) (v3) for hooks, retries, default headers or metrics, plug it in with `venusFetcher`. It is duck-typed, so Venus is **not** a dependency.

```ts
import { discover, getRss, venusFetcher } from "@braydev/venus-rss";
import { venus } from "@braydev/venus";

const fetcher = venusFetcher(venus);

const feed = await getRss("https://example.com/feed.xml", { fetcher });
const feeds = await discover("https://example.com", { fetcher });
```

With an independent client, use `createClient()` instead of `venus` (Venus v3 does not allow mixing both in one process):

```ts
import { getRss, venusFetcher } from "@braydev/venus-rss";
import { createClient } from "@braydev/venus";

const api = createClient({ headers: { Authorization: "Bearer token" }, retry: 2 });
const feed = await getRss("https://example.com/feed.xml", { fetcher: venusFetcher(api) });
```

> **`baseURL`:** a Venus scope with a `baseURL` only accepts relative paths. `getRss("/feed.xml", { fetcher })` works with it, but absolute URLs fail, and so does `discover()`, which needs an absolute URL to make a request. Use a scope without `baseURL` for those.

## Security notes

- Feed content is untrusted. `content` and `description` can contain any HTML, so sanitize it before rendering.
- If users provide the URLs and you fetch them on a server, restrict which hosts can be requested.
- To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Migrating from Venus 2.x

RSS support was removed from `@braydev/venus` 3.0 and lives here now.

| `@braydev/venus` 2.x | `@braydev/venus-rss` |
| --- | --- |
| Returned `{ ok, data, error, errorCode }`, never threw | Returns the feed and **throws** `FeedError` |
| `rssMode: "lenient"` | `mode: "lenient"` |
| `feed.sourceType` | `feed.type` (`"rss" \| "atom" \| "json"`) |
| `VenusRssFeed` / `VenusRssItem` | `FeedChannel` / `FeedItem` |
| RSS 2.0 and Atom | Also RSS 1.0 (RDF) and JSON Feed, plus `build()` and `discover()` |

```diff
- const { data, ok } = await getRss("https://example.com/rss.xml");
- if (ok) console.log(data.items);
+ const feed = await getRss("https://example.com/rss.xml");
+ console.log(feed.items);
```

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

MIT © [BrayDev](https://github.com/code-braydev)
