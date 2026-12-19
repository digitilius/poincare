# Vendored `d3-hypertree`

Pinned upstream: `https://github.com/glouwa/d3-hypertree` @ `b0fd56441df9d8aa2b4dab170c35d52bc7b32daf`.

## Reproduce

```bash
node scripts/vendor-hypertree.mjs
```

Requires Node `>=20.19`. The script clones the commit, runs `npm ci && npm run build`, and writes `d3-hypertree-2.0.0-b0fd564.tgz` plus `d3-hypertree.sha256`.

## Verify

```bash
sha256sum -c vendor/d3-hypertree.sha256
```