# YDOTCODE — Draft 1 (experimental)

Dot-pattern labels that carry a short ID. One app with a label **Studio** (editor + generator), a camera **Scanner**, a synthetic **Lab** test bench and a local **Registry**.

> © 2026 yeshwanthkumardomala. All rights reserved. See [LICENSE](LICENSE). No copying or reuse without written permission.

**Status:** rectangle labels only; the marker format (YPS-001) is an unfinished draft; accuracy numbers are from simulation — real phone and print testing is still required. A different barcode called "DotCode" already exists (see `docs/prior-art.md`); the name may change.

## Use
- `npm install`, then `npm run dev` (camera works on `localhost`; on a phone it needs HTTPS, e.g. the GitHub Pages address).
- `npm test` — engine, scanner, lab, registry (30 tests). `npm run build` — production build into `dist/`.

## Layout
`src/engine` RS codec, ID, protocol, layout · `src/generator` SVG/PDF · `src/vision` scanner + worker · `src/lab` simulator, size calculator · `src/registry` local registry · `src/ui` screens · `src/app` camera controller.

## Hosting (GitHub Pages only)
Static site; no server. The Registry lives in the browser (`localStorage`) with JSON export/import. See `docs/github-pages-deployment.md`.

## Docs
`docs/PLAN.md`, `docs/requirements.md`, `docs/prior-art.md`, `docs/testing.md`.
