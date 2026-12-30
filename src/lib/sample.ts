/**
 * A synthetic webpack 5 `stats.json` for a mid-sized React app, used by "Load sample".
 * Includes an initial vendors chunk, lazy route chunks, a concatenated module and a
 * duplicated lodash copy so every dashboard panel has something to show.
 */
type Mod = [path: string, kib: number];

const chunkDefs: { id: string; name: string; file: string; initial: boolean; mods: Mod[] }[] = [
  {
    id: 'runtime',
    name: 'runtime',
    file: 'static/js/runtime.4f1c2a.js',
    initial: true,
    mods: [
      ['webpack/runtime/jsonp chunk loading', 4.2],
      ['webpack/runtime/load script', 1.6],
      ['webpack/runtime/define property getters', 0.4],
      ['webpack/runtime/publicPath', 0.5],
    ],
  },
  {
    id: 'main',
    name: 'main',
    file: 'static/js/main.9ab3e1.js',
    initial: true,
    mods: [
      ['./src/index.tsx', 1.2],
      ['./src/App.tsx', 6.8],
      ['./src/routes.tsx', 3.1],
      ['./src/store/index.ts', 4.4],
      ['./src/store/slices/user.ts', 5.9],
      ['./src/store/slices/cart.ts', 7.3],
      ['./src/api/client.ts', 3.8],
      ['./src/components/Layout/Header.tsx', 8.2],
      ['./src/components/Layout/Sidebar.tsx', 9.6],
      ['./src/components/Layout/Footer.tsx', 2.4],
      ['./src/components/ui/Button.tsx', 3.3],
      ['./src/components/ui/Modal.tsx', 6.1],
      ['./src/components/ui/Table.tsx', 14.7],
      ['./src/hooks/useAuth.ts', 2.9],
      ['./src/utils/format.ts', 4.1],
      ['./node_modules/css-loader/dist/cjs.js!./src/styles/app.css', 38.5],
      ['./node_modules/style-loader/dist/runtime/injectStylesIntoStyleTag.js', 6.3],
    ],
  },
  {
    id: 'vendors',
    name: 'vendors',
    file: 'static/js/vendors.c71d0f.js',
    initial: true,
    mods: [
      ['./node_modules/react/cjs/react.production.min.js', 6.9],
      ['./node_modules/react/index.js', 0.2],
      ['./node_modules/react-dom/cjs/react-dom.production.min.js', 129.4],
      ['./node_modules/react-dom/client.js', 0.6],
      ['./node_modules/scheduler/cjs/scheduler.production.min.js', 4.3],
      ['./node_modules/react-router/dist/index.js', 58.2],
      ['./node_modules/react-router-dom/dist/index.js', 44.7],
      ['./node_modules/@remix-run/router/dist/router.js', 112.6],
      ['./node_modules/@reduxjs/toolkit/dist/redux-toolkit.esm.js', 72.1],
      ['./node_modules/redux/es/redux.js', 18.4],
      ['./node_modules/immer/dist/immer.esm.mjs', 29.5],
      ['./node_modules/react-redux/es/index.js', 21.3],
      ['./node_modules/axios/lib/axios.js', 3.1],
      ['./node_modules/axios/lib/core/Axios.js', 8.4],
      ['./node_modules/axios/lib/adapters/xhr.js', 9.8],
      ['./node_modules/axios/lib/helpers/buildURL.js', 2.2],
      ['./node_modules/lodash/lodash.js', 531.4],
      ['./node_modules/moment/moment.js', 173.9],
      ...[
        'af', 'ar', 'bg', 'bn', 'cs', 'da', 'de', 'el', 'es', 'fa', 'fi', 'fr', 'he', 'hi', 'hu', 'id',
        'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-cn',
      ].map((l, i): Mod => [`./node_modules/moment/locale/${l}.js`, 3.2 + ((i * 7) % 5)]),
      ['./node_modules/@babel/runtime/helpers/esm/objectSpread2.js', 1.9],
      ['./node_modules/@babel/runtime/helpers/esm/defineProperty.js', 0.8],
      ['./node_modules/classnames/index.js', 1.6],
    ],
  },
  {
    id: 'src_pages_Dashboard_tsx',
    name: 'pages-dashboard',
    file: 'static/js/pages-dashboard.1e88b2.chunk.js',
    initial: false,
    mods: [
      ['./src/pages/Dashboard/index.tsx + 4 modules', 0],
      ['./node_modules/recharts/es6/chart/generateCategoricalChart.js', 64.2],
      ['./node_modules/recharts/es6/cartesian/Bar.js', 21.4],
      ['./node_modules/recharts/es6/cartesian/Line.js', 19.8],
      ['./node_modules/recharts/es6/component/Tooltip.js', 12.7],
      ['./node_modules/d3-scale/src/linear.js', 6.4],
      ['./node_modules/d3-scale/src/time.js', 9.2],
      ['./node_modules/d3-shape/src/line.js', 4.1],
      ['./node_modules/d3-shape/src/curve/monotone.js', 3.6],
      ['./node_modules/d3-interpolate/src/value.js', 2.8],
      ['./node_modules/victory-vendor/es/d3-scale.js', 0.9],
    ],
  },
  {
    id: 'src_pages_Editor_tsx',
    name: 'pages-editor',
    file: 'static/js/pages-editor.77c0d4.chunk.js',
    initial: false,
    mods: [
      ['./src/pages/Editor/index.tsx', 9.4],
      ['./src/pages/Editor/Toolbar.tsx', 7.6],
      ['./node_modules/@codemirror/view/dist/index.js', 312.5],
      ['./node_modules/@codemirror/state/dist/index.js', 128.3],
      ['./node_modules/@codemirror/language/dist/index.js', 96.2],
      ['./node_modules/@codemirror/lang-javascript/dist/index.js', 22.4],
      ['./node_modules/@lezer/javascript/dist/index.js', 64.8],
      ['./node_modules/@lezer/common/dist/index.js', 58.1],
      ['./node_modules/@lezer/highlight/dist/index.js', 24.6],
      ['./node_modules/style-mod/src/style-mod.js', 5.1],
    ],
  },
  {
    id: 'src_pages_Reports_tsx',
    name: 'pages-reports',
    file: 'static/js/pages-reports.0b9f13.chunk.js',
    initial: false,
    mods: [
      ['./src/pages/Reports/index.tsx', 11.2],
      ['./src/pages/Reports/exportXlsx.ts', 3.9],
      ['./node_modules/xlsx/xlsx.mjs', 862.7],
      ['./node_modules/file-saver/dist/FileSaver.min.js', 2.7],
    ],
  },
  {
    id: 'src_pages_Settings_tsx',
    name: 'pages-settings',
    file: 'static/js/pages-settings.53aa6e.chunk.js',
    initial: false,
    mods: [
      ['./src/pages/Settings/index.tsx', 12.3],
      ['./src/pages/Settings/Profile.tsx', 8.9],
      ['./src/pages/Settings/Notifications.tsx', 6.2],
      ['./node_modules/react-hook-form/dist/index.esm.mjs', 76.4],
      ['./node_modules/legacy-validator/index.js', 14.2],
      ['./node_modules/legacy-validator/node_modules/lodash/lodash.js', 540.5],
    ],
  },
  {
    id: 'src_pages_Checkout_tsx',
    name: 'pages-checkout',
    file: 'static/js/pages-checkout.b20c71.chunk.js',
    initial: false,
    mods: [
      ['./src/pages/Checkout/index.tsx', 14.8],
      ['./src/pages/Checkout/PaymentForm.tsx', 11.3],
      ['./node_modules/@stripe/stripe-js/dist/stripe.esm.js', 18.6],
      ['./node_modules/@stripe/react-stripe-js/dist/react-stripe.esm.mjs', 22.9],
    ],
  },
  {
    id: 'src_pages_Help_tsx',
    name: 'pages-help',
    file: 'static/js/pages-help.e4a5c9.chunk.js',
    initial: false,
    mods: [
      ['./src/pages/Help/index.tsx', 6.4],
      ['./node_modules/marked/lib/marked.esm.js', 39.8],
      ['./node_modules/dompurify/dist/purify.es.mjs', 21.7],
    ],
  },
];

const kib = (n: number) => Math.round(n * 1024);

// Concatenated module (webpack ModuleConcatenationPlugin) for the dashboard page.
const concatenated = {
  name: './src/pages/Dashboard/index.tsx + 4 modules',
  size: kib(31.4),
  chunks: ['src_pages_Dashboard_tsx'],
  modules: [
    { name: './src/pages/Dashboard/index.tsx', size: kib(8.1) },
    { name: './src/pages/Dashboard/RevenueChart.tsx', size: kib(9.7) },
    { name: './src/pages/Dashboard/KpiCard.tsx', size: kib(4.2) },
    { name: './src/pages/Dashboard/OrdersTable.tsx', size: kib(7.3) },
    { name: './src/pages/Dashboard/useMetrics.ts', size: kib(2.1) },
  ],
};

// Minified output is roughly a third of source size for this mix.
const MINIFY = 0.34;

export const sampleStats = {
  version: '5.94.0',
  hash: 'sample0a1b2c3d4e5f',
  outputPath: '/app/build',
  assets: chunkDefs.map((c) => ({
    name: c.file,
    size: Math.round(
      (c.mods.reduce((s, [, k]) => s + kib(k), 0) + (c.id === 'src_pages_Dashboard_tsx' ? concatenated.size : 0)) *
        MINIFY,
    ),
    chunks: [c.id],
    chunkNames: [c.name],
  })),
  chunks: chunkDefs.map((c) => ({
    id: c.id,
    names: [c.name],
    files: [c.file, `${c.file}.map`],
    initial: c.initial,
    entry: c.id === 'runtime',
    rendered: true,
    size: c.mods.reduce((s, [, k]) => s + kib(k), 0),
  })),
  modules: [
    ...chunkDefs.flatMap((c) => c.mods.filter(([, k]) => k > 0).map(([name, k]) => ({ name, size: kib(k), chunks: [c.id] }))),
    concatenated,
  ],
};
