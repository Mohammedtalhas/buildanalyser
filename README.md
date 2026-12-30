# Build Analyser

A React dashboard for bundle stats files. It shows which chunks, packages and modules take up space in your build.
Files are parsed in the browser and never uploaded.

Feedback: [talha5189s@gmail.com](mailto:talha5189s@gmail.com?subject=Build%20Analyser%20feedback)

```bash
npm install
npm run dev      # http://localhost:5173 — drop a stats JSON, or click "Sample"
npm test
npm run build
```

## Supported inputs

| Tool | How to produce the JSON |
|---|---|
| webpack (incl. multi-compiler) | `npx webpack --profile --json > stats.json` |
| Create React App | `npx react-scripts build --stats` → `build/bundle-stats.json` |
| webpack-bundle-analyzer / Next.js | `analyzerMode: 'json'` → `report.json` |
| Vite / Rollup | `rollup-plugin-visualizer` with `template: 'raw-data'` |
| esbuild | `metafile: true`, write `result.metafile` to disk |
| Flutter | `flutter build appbundle\|apk\|ios --analyze-size` → `*-code-size-analysis_*.json` |
| Anything else | `{ "chunks" \| "splits" \| "bundles": [...] }` (see below) |

You can also open a file by URL: `http://localhost:5173/?file=/my-stats.json` loads a JSON placed in the project root.

**Flutter notes:** the Dart AOT snapshot (`libapp.so`) and the engine each get their own chunk. Dart code is grouped
by `.dart` file; `package:` entries are packages, `dart:` libraries count as SDK. The Dart breakdown is uncompressed, so
it is scaled to `libapp.so`'s size in the package. App Bundle `BUNDLE-METADATA` (ProGuard map, debug symbols) is
left out because it is never delivered to devices.

Generic shape — each chunk can omit `modules`, and `splits` may also be a map of `name → size`:

```json
{
  "splits": [
    { "name": "vendor", "size": 482133, "gzip": 151002, "initial": true,
      "files": ["vendor.js"], "modules": [{ "path": "node_modules/react-dom/index.js", "size": 132000 }] }
  ]
}
```

## Dashboard

- **KPIs**: total size, initial-load size, largest chunk, module/package counts, node_modules share, duplicate packages
- **Composition**: bytes from your code vs node_modules vs bundler runtime
- **Treemap**: chunk → directory/package → module; hover for details, click a group to zoom in
- **Chunks table**: sortable, flags chunks over a size budget (244 KiB by default, webpack's warning threshold); click a row to filter every panel to that chunk
- **Duplicate packages**: the same package bundled from more than one `node_modules` location
- **Largest modules / Packages**: searchable, ranked tables

## Deploy

`npm run deploy` builds the site and publishes it to the `gh-pages` branch, served at
<https://mohammedtalhas.github.io/buildanalyser/>.

## Analytics

Production builds can use Google Analytics 4. Set the Measurement ID as `VITE_GA_ID` in `.env.production`; leave it empty
to turn analytics off. It loads only after a visitor accepts, and never receives file names, contents or `?file=` URLs.

Events: `report_loaded`, `report_failed`, `comparison_file_loaded`, `theme_changed`, `feedback_clicked`.

## Compare two builds

Open **Compare** and add an older and a newer report from the same tool. It shows the change in total size and what grew,
shrank, was added or was removed, by package, file and chunk. Chunks are matched even when their build hash changes.

## Layout

```
src/lib/parse.ts     format detection and parsers that normalise every format to one Bundle shape
src/lib/analyze.ts   module/package aggregation, duplicate detection, chunk colour assignment
src/lib/tree.ts      treemap hierarchy (node_modules packages are kept as one node)
src/components/      Treemap (d3-hierarchy + SVG), tables, KPI tiles
```

## Licence

[MIT](LICENSE)
