# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-14

First release. The RSS and Atom support that used to live in `@braydev/venus` (removed in its 3.0) is now a standalone package, `@braydev/venus-rss`.

### Added

**Reading**
- `getRss()` / `getMultipleRss()`: fetch and parse one or many feeds, with `concurrency` and `merge` (newest first, undated items last).
- `parse()`: RSS 2.0, RSS 0.9x, RSS 1.0 (RDF), Atom 1.0 and JSON Feed, with Media RSS, enclosures and iTunes tags.
- `mode: "lenient"` to extract data from non-standard XML.
- A default request timeout of 15 s (`timeout: 0` disables it).

**Writing and discovery**
- `build()`: RSS 2.0, Atom 1.0 and JSON Feed 1.1 generation, item images included.
- `discover()` / `discoverFromHtml()`: find the feed links of a page or an HTML string.

**Errors and integration**
- `FeedError` with stable codes: `HTTP_ERROR`, `TIMEOUT`, `ABORTED`, `NETWORK_ERROR`, `EMPTY_BODY`, `PARSE_ERROR` and `UNSUPPORTED_FORMAT`.
- `venusFetcher()`: use a `@braydev/venus` client as the transport without depending on it. Timeouts, aborts and network failures, retried or not, surface as `TIMEOUT`, `ABORTED` and `NETWORK_ERROR`.

### Changed

Compared with `getRss` in `@braydev/venus` 2.x (see the [migration table](README.md#migrating-from-venus-2x)):
- Failures throw a `FeedError` instead of returning `{ ok: false }`.
- Text values are never coerced to numbers: a GUID such as `007` stays `"007"`.
- HTML entities (`&#8217;`, `&amp;`, ...) are decoded.

### Requirements

- Node.js 18 or newer, or a runtime with a standard `fetch`.
- One runtime dependency: `fast-xml-parser` 5.12.1 or newer.

[1.0.0]: https://github.com/code-braydev/Venus-rss/releases/tag/v1.0.0
