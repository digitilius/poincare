# Digitilius Poincaré — public website

Static marketing and documentation site for [Digitilius Poincaré](https://poincare.digitilius.online), built as an isolated Astro package.

## Prerequisites

From the **repository root**:

```bash
npm ci
cd vendor && sha256sum -c d3-hypertree.sha256 && cd ..
npm run build
```

This produces `dist/poincare.mjs`, which the website consumes via `"@digitilius/poincare": "file:.."`.

## Development

```bash
cd website
npm ci
npm run dev
```

## Gallery datasets

Committed graphs live under `public/data/`. Regenerate offline (requires network) with:

```bash
cd website
node scripts/build-datasets.mjs
node scripts/build-formula-1.mjs
node scripts/build-ai-models.mjs
node scripts/build-ai-models.mjs --from-snapshot
```

Optional arguments for `build-datasets.mjs`: `spring`, `tree`, `movie` to refresh one dataset.

## CI (local)

```bash
cd website
npm run ci
```

The website pipeline typechecks sources, enforces the public API boundary (`check-no-hypertree.mjs`), verifies the Quick Start snippet against `dist/poincare.d.ts`, runs unit tests, builds static `dist/`, checks the Home bundle, and runs Playwright Chromium tests against the production build via `astro preview`.

## License

Same as the library: PolyForm Small Business 1.0.0. Website copy must not describe the product as open source.