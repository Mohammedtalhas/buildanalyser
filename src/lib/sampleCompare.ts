import type { Bundle, Chunk, ChunkModule } from './types';
import { parseBundle } from './parse';
import { sampleStats } from './sample';

/** Before/after pair: moment is swapped for dayjs, xlsx is trimmed, and the editor gains a plugin. */
export function sampleComparison(): { before: Bundle; after: Bundle } {
  const before = parseBundle(sampleStats);
  const kib = 1024;
  const edit = (c: Chunk, f: (m: ChunkModule[]) => ChunkModule[]): Chunk => {
    const modules = f(c.modules);
    const bytes = (m: ChunkModule[]) => m.reduce((s, x) => s + x.size, 0);
    // Module sizes are pre-minification, so scale the change to the emitted size.
    const size = Math.round((c.size * bytes(modules)) / bytes(c.modules));
    return { ...c, modules, size };
  };
  const chunks = before.chunks.map((c) => {
    if (c.name === 'vendors')
      return edit(c, (m) => [
        ...m.filter((x) => !x.path.startsWith('node_modules/moment/')),
        { path: 'node_modules/dayjs/dayjs.min.js', size: 7 * kib },
      ]);
    if (c.name === 'pages-reports')
      return edit(c, (m) => m.map((x) => (x.path.includes('/xlsx/') ? { ...x, size: 418 * kib } : x)));
    if (c.name === 'pages-editor')
      return edit(c, (m) => [...m, { path: 'node_modules/@codemirror/autocomplete/dist/index.js', size: 84 * kib }]);
    if (c.name === 'main')
      return edit(c, (m) => m.map((x) => (x.path.endsWith('Table.tsx') ? { ...x, size: x.size + 9 * kib } : x)));
    return c;
  });
  return { before, after: { ...before, chunks } };
}
