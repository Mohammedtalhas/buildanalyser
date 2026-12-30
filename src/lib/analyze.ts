import type { Chunk } from './types';
import { kindOf, packageOf, type ModuleKind } from './paths';

export interface ModuleRow {
  path: string;
  /** Size of one copy. */
  size: number;
  pkg: string | null;
  kind: ModuleKind;
  chunkIds: string[];
}

export interface PackageRow {
  name: string;
  /** Unique module bytes belonging to the package. */
  size: number;
  modules: number;
  chunkIds: string[];
  /** Distinct install locations; more than one means duplicated copies. */
  roots: string[];
}

export interface Analysis {
  modules: ModuleRow[];
  packages: PackageRow[];
  composition: Record<ModuleKind, number>;
  moduleBytes: number;
}

/**
 * Aggregate modules and packages across the given chunks. With `shared` (bundler output), a path
 * in several chunks is one module counted once; otherwise (size trees such as Flutter's) equal
 * paths in different chunks are separate files.
 */
export function analyze(chunks: Chunk[], shared = true): Analysis {
  const mods = new Map<string, ModuleRow>();
  for (const c of chunks) {
    // A chunk without module data (e.g. a native .so) counts as a single opaque module.
    const list = c.modules.length ? c.modules : [{ path: c.name, size: c.size }];
    for (const m of list) {
      const key = shared ? m.path : `${c.id}\u0000${m.path}`;
      let row = mods.get(key);
      if (!row) {
        row = { path: m.path, size: 0, pkg: packageOf(m.path)?.name ?? null, kind: kindOf(m.path), chunkIds: [] };
        mods.set(key, row);
      }
      row.size = Math.max(row.size, m.size);
      if (!row.chunkIds.includes(c.id)) row.chunkIds.push(c.id);
    }
  }

  const pkgs = new Map<string, PackageRow & { rootSet: Set<string>; chunkSet: Set<string> }>();
  const composition: Record<ModuleKind, number> = { app: 0, vendor: 0, runtime: 0 };
  let moduleBytes = 0;
  for (const row of mods.values()) {
    composition[row.kind] += row.size;
    moduleBytes += row.size;
    const info = packageOf(row.path);
    if (!info) continue;
    let p = pkgs.get(info.name);
    if (!p) {
      p = { name: info.name, size: 0, modules: 0, chunkIds: [], roots: [], rootSet: new Set(), chunkSet: new Set() };
      pkgs.set(info.name, p);
    }
    p.size += row.size;
    p.modules += 1;
    p.rootSet.add(info.root);
    row.chunkIds.forEach((id) => p.chunkSet.add(id));
  }

  const packages = [...pkgs.values()]
    .map(({ rootSet, chunkSet, ...p }) => ({ ...p, roots: [...rootSet].sort(), chunkIds: [...chunkSet] }))
    .sort((a, b) => b.size - a.size);

  return {
    modules: [...mods.values()].sort((a, b) => b.size - a.size),
    packages,
    composition,
    moduleBytes,
  };
}

export const MAX_SLOTS = 8;

/**
 * Assign each chunk a fixed categorical slot by size rank over the *whole* bundle, so colors
 * follow the chunk when filtering. With more than 8 chunks, the 8th slot onwards fold into "other".
 */
export function chunkColors(chunks: Chunk[]): Map<string, string> {
  const sorted = [...chunks].sort((a, b) => b.size - a.size);
  const fold = sorted.length > MAX_SLOTS;
  return new Map(
    sorted.map((c, i) => [
      c.id,
      fold && i >= MAX_SLOTS - 1 ? 'var(--series-other)' : `var(--series-${i + 1})`,
    ]),
  );
}
