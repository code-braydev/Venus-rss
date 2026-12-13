# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-13

First release. The RSS/Atom support that used to live in `@braydev/venus` (removed in its 3.0) now ships as a standalone package, `@braydev/venus-rss`.

### Added
- `getRss()` / `getMultipleRss()`: fetch and parse one or many feeds, with `concurrency` and `merge` (newest first, undated items last).
- `parse()`: RSS 2.0, RSS 0.9x, RSS 1.0 (RDF), Atom 1.0 and JSON Feed, with Media RSS, enclosures and iTunes tags. `mode: "lenient"` extracts data from non-standard XML.
- `build()`: RSS 2.0, Atom 1.0 and JSON Feed 1.1 generation (item images included).
- `discover()` / `discoverFromHtml()`: find feed links in a page or an HTML string.
- `FeedError` with stable codes (`HTTP_ERROR`, `TIMEOUT`, `ABORTED`, `NETWORK_ERROR`, `EMPTY_BODY`, `PARSE_ERROR`, `UNSUPPORTED_FORMAT`).
- `venusFetcher()`: adapter to use a `@braydev/venus` client as the transport, without depending on it. Timeouts, aborts and network failures reported by the client surface as `TIMEOUT`, `ABORTED` and `NETWORK_ERROR`.
- Default request timeout of 15 s (`timeout: 0` disables it).

### Behavior notes
- Text values are never coerced to numbers: a GUID such as `007` stays `"007"`.
- HTML entities (`&#8217;`, `&amp;`, ...) are decoded.
- Failures throw instead of returning `{ ok: false }`. See the migration table in the README.

[1.0.0]: https://github.com/code-braydev/venus-rss/releases/tag/v1.0.0
