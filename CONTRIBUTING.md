# Contributing

Thanks for helping improve `@braydev/venus-rss`.

## Setup

Development needs Node.js 20.19+ or 22.12+ (the published package supports Node 18+).

```bash
git clone https://github.com/code-braydev/Venus-rss.git
cd Venus-rss
npm ci
```

| Command | What it does |
| --- | --- |
| `npm test` | Run the tests |
| `npm run test:coverage` | Tests with coverage thresholds |
| `npm run typecheck` | Type check without emitting |
| `npm run build` | Build ESM, CJS and type declarations into `dist/` |

## Pull requests

1. Fork and create a branch from `dev`.
2. Add tests for behavior changes. Parser bugs are easiest to fix with a small fixture in `test/fixtures/`.
3. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, ...).
4. Add user-facing changes to `CHANGELOG.md`.
5. Open a pull request against `dev`. `main` only receives release-ready code and requires CI to pass.

## Releasing (maintainers)

1. In a pull request, bump `version` in `package.json` (`npm version X.Y.Z --no-git-tag-version`) and add a `## [X.Y.Z]` section to `CHANGELOG.md`.
2. Merge it into `main`.
3. Tag that commit and push the tag:

   ```bash
   git switch main && git pull
   git tag vX.Y.Z && git push origin vX.Y.Z
   ```

The `Release` workflow publishes to npm with Trusted Publishing and creates the GitHub release from the changelog section. Pushing commits never publishes anything.

## Reporting bugs

Open an issue with the feed (or a minimal snippet that reproduces the problem), the code you ran and the result you expected. Remove any tokens or private URLs first.
