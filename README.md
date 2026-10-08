# venus-rss

> **Fast, elegant, and universal RSS/Atom/JSON feed builder, parser, and discoverer with batch fetching support.**

Designed for Node.js, Bun, Deno, and browser/Edge runtimes. Independent, lightweight (~30 KB uncompressed, ~8 KB gzipped), with zero HTTP dependencies and TypeScript-first types.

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
npm install venus-rss
# or
pnpm add venus-rss
# or
bun add venus-rss
```

---

## 🚀 Quick Start

### 1. Fetching a Feed (`getRss`)

```ts
import { getRss } from "venus-rss";

// Fetch and parse a single feed
const feed = await getRss("https://news.ycombinator.com/rss");

console.log(feed.title);
for (const item of feed.items) {
  console.log(`- ${item.title} (${item.link})`);
}
```

---

### 2. Batch Fetching / Múltiples Feeds en un solo llamado

Fetch multiple feeds in parallel with controlled concurrency and error resilience:

```ts
import { getRss } from "venus-rss";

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
import { parse } from "venus-rss";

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
`venus-rss` automatically inspects:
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
import { build } from "venus-rss";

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
import { discover } from "venus-rss";

// From a website URL:
const feeds = await discover("https://midu.dev");
// [
//   { title: "RSS Feed", url: "https://midu.dev/rss.xml", type: "rss" },
//   { title: "Atom Feed", url: "https://midu.dev/atom.xml", type: "atom" }
// ]

// Or from an HTML string:
const localFeeds = discover(htmlString, { baseUrl: "https://example.com" });
```

---

### 6. Using with `@braydev/venus`

If your project already uses `@braydev/venus` for advanced HTTP operations (interceptors, custom retry policies, base URLs), simply pass it via `fetcher`:

```ts
import { getRss } from "venus-rss";
import { get } from "@braydev/venus";

const feed = await getRss("https://private-blog.com/feed.xml", {
  fetcher: async (url, init) => {
    const res = await get(url, { headers: init?.headers as any });
    return {
      ok: res.ok,
      status: res.status,
      text: async () => res.data as string,
    };
  },
});
```

---

## 📄 License

MIT © [braydev](https://github.com/code-braydev)
