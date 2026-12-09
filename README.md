# Nordic CLI

Terminal adapter for the Nordic local notebook. Shares the same vault format as `nordic.el` and the Obsidian plugin: `manifest.json`, Markdown/Org notes, BibTeX, Git review blocks and a local parsed-article cache.

## Install

```bash
npm install -g github:aurora-ember-bio-lab/nordic-cli
```

## Commands

```
nordic new <slug> "<title>"   Create a study in NORDIC_VAULT
nordic list                   List studies
nordic search "<query>"       Paid literature search (NORDIC_TOKEN required)
nordic publish [slug] [fmt]   Submit a publication job and download the result
nordic cache [slug]           List locally cached sources
nordic template list|new|buy  Free bundled templates and paid imports
nordic buy [articles-20]      Stripe Checkout for 20/50/100 article credits

Hybrid model: 20 templates ship with the client without updates; 200 premium templates are fetched from nordiclab.app and cost one credit on first import.
```

Environment: `NORDIC_VAULT` (default `~/nordic`), `NORDIC_API` (default `https://www.nordiclab.app`), `NORDIC_TOKEN` (a `nk_live_*` token).

Run `node test/core.test.js` for the shared-format tests.

## Author and licence

Aurora Ember Cyber Bio Lab. MIT — see `LICENSE`.
