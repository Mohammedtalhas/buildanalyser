import type { Bundle, Chunk } from './types';
import { analyze } from './analyze';

export type ChangeStatus = 'added' | 'removed' | 'grew' | 'shrank' | 'same';

export interface ChangeRow {
  key: string;
  name: string;
  /** Extra context, e.g. the chunk a file lives in. */
  detail?: string;
  before: number;
  after: number;
  delta: number;
  status: ChangeStatus;
}

export interface Comparison {
  total: ChangeRow;
  chunks: ChangeRow[];
  packages: ChangeRow[];
  modules: ChangeRow[];
  /** Changed modules rolled up to package or folder, for the treemap. */
  areas: ChangeRow[];
  warnings: string[];
}

interface Item {
  name: string;
  detail?: string;
  size: number;
}

/** Drop a build hash from a file name: `index-BDcxcAuM.js` → `index.js`. Ordinary words are kept. */
export function stripHash(name: string): string {
  return name.replace(/[.\-_]([A-Za-z0-9_-]{6,32})(?=(\.chunk)?\.(js|mjs|cjs|css)$)/, (whole, h: string) => {
    const hex = /^[0-9a-f]+$/.test(h) && /\d/.test(h);
    const base64ish = h.length === 8 && (/\d/.test(h) || /[a-z][A-Z]|[A-Z]{2}/.test(h));
    return hex || base64ish ? '' : whole;
  });
}

/** Map every chunk to a key that is stable between builds. */
function chunkKeys(before: Chunk[], after: Chunk[]): [Map<string, string>, Map<string, string>] {
  const count = (list: Chunk[], f: (c: Chunk) => string) => {
    const m = new Map<string, number>();
    for (const c of list) m.set(f(c), (m.get(f(c)) ?? 0) + 1);
    return m;
  };
  const strip = (c: Chunk) => stripHash(c.name);
  const b = count(before, strip);
  const a = count(after, strip);
  // Only merge when it is unambiguous on both sides.
  const key = (c: Chunk) => (b.get(strip(c)) === 1 && a.get(strip(c)) === 1 ? strip(c) : c.name);
  const keys = (list: Chunk[]) => {
    const seen = new Map<string, number>();
    return new Map(
      list.map((c) => {
        const k = key(c);
        const n = seen.get(k) ?? 0;
        seen.set(k, n + 1);
        return [c.id, n ? `${k} (${n + 1})` : k];
      }),
    );
  };
  return [keys(before), keys(after)];
}

function row(key: string, b: Item | undefined, a: Item | undefined): ChangeRow {
  const before = b?.size ?? 0;
  const after = a?.size ?? 0;
  const delta = after - before;
  const status: ChangeStatus = !b ? 'added' : !a ? 'removed' : delta > 0 ? 'grew' : delta < 0 ? 'shrank' : 'same';
  const src = (a ?? b)!;
  return { key, name: src.name, detail: src.detail, before, after, delta, status };
}

function diff(before: Map<string, Item>, after: Map<string, Item>): ChangeRow[] {
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((k) => row(k, before.get(k), after.get(k)))
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta) || y.after - x.after);
}

function add(map: Map<string, Item>, key: string, item: Item) {
  const cur = map.get(key);
  if (cur) cur.size += item.size;
  else map.set(key, { ...item });
}

/** First two folders of an app path; deep enough to be useful, shallow enough to group. */
function folderOf(path: string): string {
  const dirs = path.split('/').slice(0, -1);
  return dirs.length ? `${dirs.slice(0, 2).join('/')}/` : path;
}

export function compareBundles(before: Bundle, after: Bundle): Comparison {
  const [beforeKeys, afterKeys] = chunkKeys(before.chunks, after.chunks);

  const collect = (b: Bundle, keys: Map<string, string>) => {
    const shared = b.sharedModules ?? true;
    const { modules, packages } = analyze(b.chunks, shared);
    const mods = new Map<string, Item>();
    const areas = new Map<string, Item>();
    for (const m of modules) {
      const chunk = keys.get(m.chunkIds[0]) ?? m.chunkIds[0];
      const prefix = shared ? '' : `${chunk}\u0000`;
      add(mods, prefix + m.path, { name: m.path, detail: shared ? undefined : chunk, size: m.size });
      const area = m.pkg ?? folderOf(m.path);
      add(areas, prefix + area, { name: area, detail: shared ? undefined : chunk, size: m.size });
    }
    return {
      mods,
      areas,
      pkgs: new Map(packages.map((p) => [p.name, { name: p.name, size: p.size }])),
      chunks: new Map(b.chunks.map((c) => [keys.get(c.id)!, { name: keys.get(c.id)!, size: c.size }])),
      total: b.chunks.reduce((s, c) => s + c.size, 0),
    };
  };
  const b = collect(before, beforeKeys);
  const a = collect(after, afterKeys);

  const warnings: string[] = [];
  if (before.format !== after.format) {
    warnings.push('These reports come from different tools, so their sizes may not be measured the same way.');
  }
  return {
    total: row('total', { name: 'Total', size: b.total }, { name: 'Total', size: a.total }),
    chunks: diff(b.chunks, a.chunks),
    packages: diff(b.pkgs, a.pkgs),
    modules: diff(b.mods, a.mods),
    areas: diff(b.areas, a.areas).filter((r) => r.delta !== 0),
    warnings,
  };
}
