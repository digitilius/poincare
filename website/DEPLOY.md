# Deploying the Digitilius Poincaré public website

This site is a **static** Astro build. It does not run Node on the server. Build on a clean checkout, sync `website/dist/` to your host, and serve it with any static file server (Nginx example below).

The library is **source-available** under the [PolyForm Small Business License 1.0.0](https://polyformproject.org/licenses/small-business/1.0.0) — not open source.

## Prerequisites

- Node.js **22+** and npm
- Git access to the `digitilius/poincare` repository

## Clean-checkout build

From the repository root:

```bash
npm ci
npm run build
cd website
npm ci
npm run build
npm run preview
```

`npm run preview` serves `website/dist` at `http://127.0.0.1:4321` for local smoke checks.

The website `prebuild` step ensures the parent library is built (`website/scripts/ensure-lib-built.mjs`) and regenerates favicons. CI runs the full gate via `cd website && npm run ci` (typecheck, boundary checks, unit tests, production build, bundle budget, Playwright on Chromium).

## Output layout (`website/dist/`)

After `npm run build` inside `website/`:

| Path | Purpose |
|------|---------|
| `index.html`, route folders (`docs/`, `gallery/`, `technology/`, …) | Pre-rendered HTML |
| `_astro/` | Hashed JS/CSS assets (long-cache) |
| `data/` | Gallery and demo graph JSON |
| `robots.txt`, `sitemap-index.xml`, `sitemap-*.xml` | SEO |
| `favicon.ico`, `poincare-favicon.svg`, … | Icons |

Canonical site URL: **https://poincare.digitilius.online**

## Sync to the server

Example using `rsync` (replace user, host, and target path):

```bash
rsync -avz --delete \
  website/dist/ \
  deploy@your-host.example:/var/www/poincare/dist/
```

Use `--delete` only when the destination should exactly mirror `dist` (removes stale hashed assets under `_astro/`).

## Nginx

See [`deploy/nginx.example.conf`](deploy/nginx.example.conf) for a production-oriented template:

- `port_in_redirect off;` and `absolute_redirect off;` so Nginx emits relative redirects on the same host when a URL needs a trailing slash (matches Astro’s `trailingSlash: 'always'` build output without baking `:port` or the wrong scheme into redirects).
- `try_files $uri $uri/ =404;` for static routes
- `error_page 404 /404.html;`
- Long immutable caching for `/_astro/*`
- Shorter caching for HTML and `/data/*`
- gzip and baseline security headers
- HTTP → HTTPS redirect and TLS placeholder comments

Point `root` at the directory that contains `index.html` (the synced `dist` folder).

## Cache header strategy

| Content | Suggested `Cache-Control` |
|---------|---------------------------|
| `/_astro/*` | `public, max-age=31536000, immutable` |
| `/data/*.json` | `public, max-age=3600` (or shorter if datasets change often) |
| HTML pages | `public, max-age=300, must-revalidate` |

Invalidate HTML quickly after deploy so visitors pick up new copy; hashed assets under `_astro/` can stay cached indefinitely.

## Post-deploy smoke checklist

1. **Home** — `https://poincare.digitilius.online/` loads, hero visualization mounts, no console errors.
2. **Docs** — `/docs/getting-started/` and `/docs/api/` render; copy-code works.
3. **Gallery** — `/gallery/` and one demo page load graph data.
4. **Technology** — `/technology/mathematics/poincare-disk-model/` renders figures and math.
5. **404** — unknown path returns the styled 404 page.
6. **SEO** — `https://poincare.digitilius.online/robots.txt` lists the sitemap; `sitemap-index.xml` opens and includes primary routes.
7. **Assets** — favicon and `/_astro/` responses return 200 with expected cache headers.

For repeatable checks before deploy, run `cd website && npm run ci` and optionally `npm run test:e2e:all-browsers` where Firefox and WebKit are installed.