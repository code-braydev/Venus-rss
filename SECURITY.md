# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | Yes |

## Reporting a vulnerability

Please do **not** open a public issue. Use GitHub's [private vulnerability reporting](https://github.com/code-braydev/venus-rss/security/advisories/new) and include the affected version, steps to reproduce and the impact you see.

## Scope notes

This library parses untrusted feeds. It does not sanitize the HTML inside `content` or `description`: sanitize it before rendering. If you pass user-provided URLs to `getRss` or `discover` on a server, restrict which hosts can be requested.
