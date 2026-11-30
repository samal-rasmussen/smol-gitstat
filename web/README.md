# smol-gitstat web frontend

The browser app that the `smol-gitstat` CLI serves on 127.0.0.1: activity graphs over
time, per-author and per-file-type summaries, and a browsable commit list, with
configurable aliases, file filters and exclusions. See the [root README](../README.md)
for how to run it.

Everything runs client-side. Data is stored only in the browser (IndexedDB) and can be
removed with the "Clear data" button on the upload page.

## Running

The app is buildless: plain HTML, CSS and JavaScript ES modules, with
[Alpine.js](https://alpinejs.dev), [Chart.js](https://www.chartjs.org) and
[Pico CSS](https://picocss.com) vendored in `vendor/`. To work on it without the CLI:

```sh
npm install
npm run dev
```

and open http://localhost:3000. Load data by dropping a JSON file written by the CLI on
the upload page, or with the "Load sample" button (`samples/smol-gitstat-web.json`).

## Developing

There is no build step; edit and reload. The JavaScript is JSDoc-typed and checked by
`tsc`. Four commands keep the tree green:

```sh
npm run check          # tsc over the JSDoc types
npm run lint           # oxlint
npm run fmt -- --check # oxfmt
npm test               # unit tests (node:test)
```

End-to-end tests use Playwright (`npx playwright install chromium` once):

```sh
npm run test:e2e
```

`AGENTS.md` describes the architecture and how to work in the project.
