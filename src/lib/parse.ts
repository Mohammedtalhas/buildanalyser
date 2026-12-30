/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Bundle, Chunk, ChunkModule } from './types';
import { cleanPath } from './paths';
import { fmtBytes } from './format';

export class ParseError extends Error {}

type Json = any;

const isObj = (v: unknown): v is Record<string, Json> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const optNum = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const basename = (f: string) => f.split('/').pop() || f;
const sum = (mods: ChunkModule[]) => mods.reduce((s, m) => s + m.size, 0);

/**
 * Detect the stats format and normalise it into a {@link Bundle}.
 *
 * Supported: webpack `stats.json` (incl. multi-compiler `children`), webpack-bundle-analyzer
 * JSON report, esbuild metafile, rollup-plugin-visualizer `raw-data`, Flutter `--analyze-size`
 * output (or any `{ n | name, value, children }` tree), and a generic `{ chunks | splits | bundles }` shape.
 */
export function parseBundle(raw: unknown): Bundle {
  let bundle: Bundle;
  if (Array.isArray(raw)) {
    const first = raw[0];
    bundle =
      isObj(first) && 'label' in first && ('statSize' in first || 'parsedSize' in first)
        ? parseAnalyzerReport(raw)
        : parseGeneric(raw);
  } else if (!isObj(raw)) {
    throw new ParseError('Expected a JSON object or array.');
  } else if (isObj(raw.nodeParts) && isObj(raw.nodeMetas)) {
    bundle = parseVisualizer(raw);
  } else if (isObj(raw.outputs) && isObj(raw.inputs)) {
    bundle = parseEsbuild(raw);
  } else if (looksLikeWebpack(raw)) {
    bundle = parseWebpack(raw);
  } else if (raw.chunks ?? raw.splits ?? raw.bundles) {
    bundle = parseGeneric(raw.chunks ?? raw.splits ?? raw.bundles);
  } else if (Array.isArray(raw.children) && ('n' in raw || 'name' in raw)) {
    bundle = parseSizeTree(raw);
  } else {
    const keys = Object.keys(raw).slice(0, 12);
    throw new ParseError(
      'Unrecognised format. Expected webpack stats, an esbuild metafile, rollup-plugin-visualizer raw-data, or { chunks: [...] }. ' +
        `Top-level keys in this file: ${keys.length ? keys.join(', ') : '(none)'}${Object.keys(raw).length > keys.length ? ', …' : ''}.`,
    );
  }
  bundle.chunks = dedupeIds(bundle.chunks.filter((c) => c.size > 0 || c.modules.length > 0));
  if (!bundle.chunks.length) throw new ParseError('No chunks with a size were found in this file.');
  return bundle;
}

function looksLikeWebpack(raw: Json): boolean {
  if (Array.isArray(raw.assets)) return true;
  if (Array.isArray(raw.children) && raw.children.some(looksLikeWebpack)) return true;
  return (
    Array.isArray(raw.chunks) &&
    raw.chunks.some((c: Json) => isObj(c) && ('names' in c || 'hash' in c || 'rendered' in c))
  );
}

function dedupeIds(chunks: Chunk[]): Chunk[] {
  const seen = new Map<string, number>();
  return chunks.map((c) => {
    const n = seen.get(c.id) ?? 0;
    seen.set(c.id, n + 1);
    return n ? { ...c, id: `${c.id}#${n}` } : c;
  });
}

// ---------------------------------------------------------------- webpack

function parseWebpack(stats: Json): Bundle {
  const warnings: string[] = [];
  if ((!Array.isArray(stats.chunks) || !stats.chunks.length) && Array.isArray(stats.children)) {
    const children = stats.children.filter(looksLikeWebpack);
    const multi = children.length > 1;
    const chunks = children.flatMap((child: Json, i: number) => {
      const label = String(child.name ?? i);
      return parseWebpack(child).chunks.map((c) => ({
        ...c,
        id: multi ? `${label}:${c.id}` : c.id,
        name: multi ? `${label}/${c.name}` : c.name,
      }));
    });
    return { format: 'webpack', chunks, warnings };
  }
  if (!Array.isArray(stats.chunks)) {
    throw new ParseError('webpack stats has no `chunks`. Re-run with `webpack --json` (chunks enabled).');
  }

  const assetSize = new Map<string, number>();
  for (const a of stats.assets ?? []) if (a?.name) assetSize.set(a.name, num(a.size));

  const flatten = (m: Json): Json[] =>
    Array.isArray(m.modules) && m.modules.length ? m.modules.flatMap(flatten) : [m];
  const toModule = (m: Json): ChunkModule => ({
    path: cleanPath(m.name ?? m.identifier ?? String(m.id)),
    size: num(m.size),
  });

  const byChunk = new Map<string, ChunkModule[]>();
  const push = (id: string, m: ChunkModule) => {
    const list = byChunk.get(id);
    if (list) list.push(m);
    else byChunk.set(id, [m]);
  };

  const chunksHaveModules = stats.chunks.some((c: Json) => Array.isArray(c.modules) && c.modules.length);
  if (chunksHaveModules) {
    for (const c of stats.chunks)
      for (const m of c.modules ?? []) for (const x of flatten(m)) push(String(c.id), toModule(x));
  } else {
    for (const m of stats.modules ?? []) {
      const ids: string[] = (m.chunks ?? []).map(String);
      for (const x of flatten(m)) for (const id of ids) push(id, toModule(x));
    }
    if (!stats.modules) warnings.push('No module data in stats; showing chunk sizes only.');
  }

  const chunks: Chunk[] = stats.chunks.map((c: Json): Chunk => {
    const id = String(c.id);
    const files: string[] = (c.files ?? []).filter((f: string) => !f.endsWith('.map'));
    const modules = byChunk.get(id) ?? [];
    const emitted = files.reduce((s, f) => s + (assetSize.get(f) ?? 0), 0);
    return {
      id,
      name: String(c.names?.[0] ?? c.name ?? (files[0] ? basename(files[0]) : `chunk ${id}`)),
      files,
      size: emitted || num(c.size) || sum(modules),
      initial: Boolean(c.initial ?? c.entry),
      modules,
    };
  });
  return { format: 'webpack', chunks, warnings };
}

// ------------------------------------------------- webpack-bundle-analyzer

function parseAnalyzerReport(items: Json[]): Bundle {
  const chunks = items.map((a, i): Chunk => {
    const modules: ChunkModule[] = [];
    const walk = (groups: Json[]) => {
      for (const g of groups ?? []) {
        if (Array.isArray(g.groups) && g.groups.length) walk(g.groups);
        else
          modules.push({
            path: cleanPath(g.path ?? g.label),
            size: num(g.parsedSize ?? g.statSize),
            gzip: optNum(g.gzipSize),
          });
      }
    };
    walk(a.groups);
    return {
      id: String(a.label ?? i),
      name: basename(String(a.label ?? `chunk ${i}`)),
      files: [String(a.label)],
      size: num(a.parsedSize ?? a.statSize) || sum(modules),
      gzip: optNum(a.gzipSize),
      initial: isObj(a.isInitialByEntrypoint) && Object.keys(a.isInitialByEntrypoint).length > 0,
      modules,
    };
  });
  return { format: 'webpack-bundle-analyzer', chunks, warnings: [] };
}

// ------------------------------------------------------------------ esbuild

function parseEsbuild(meta: Json): Bundle {
  const chunks = Object.entries<Json>(meta.outputs)
    .filter(([file]) => !file.endsWith('.map'))
    .map(([file, o]): Chunk => {
      const modules = Object.entries<Json>(o.inputs ?? {})
        .map(([p, v]) => ({ path: cleanPath(p), size: num(v.bytesInOutput) }))
        .filter((m) => m.size > 0);
      return {
        id: file,
        name: basename(file),
        files: [file],
        size: num(o.bytes) || sum(modules),
        initial: Boolean(o.entryPoint),
        modules,
      };
    });
  return { format: 'esbuild', chunks, warnings: [] };
}

// ---------------------------------------------- rollup-plugin-visualizer

function parseVisualizer(data: Json): Bundle {
  const gzip = Boolean(data.options?.gzip);
  const byBundle = new Map<string, ChunkModule[]>();
  const entries = new Set<string>();
  for (const meta of Object.values<Json>(data.nodeMetas)) {
    for (const [bundle, partUid] of Object.entries<Json>(meta.moduleParts ?? {})) {
      const part = data.nodeParts[partUid];
      if (!part) continue;
      const list = byBundle.get(bundle) ?? [];
      list.push({
        path: cleanPath(meta.id),
        size: num(part.renderedLength),
        gzip: gzip ? num(part.gzipLength) : undefined,
      });
      byBundle.set(bundle, list);
      if (meta.isEntry) entries.add(bundle);
    }
  }
  const chunks = [...byBundle].map(([file, modules]): Chunk => ({
    id: file,
    name: basename(file),
    files: [file],
    size: sum(modules),
    gzip: gzip ? modules.reduce((s, m) => s + (m.gzip ?? 0), 0) : undefined,
    initial: entries.has(file),
    modules,
  }));
  const warnings = ['Sizes are rendered (pre-minification) lengths from rollup-plugin-visualizer.'];
  return { format: 'rollup-visualizer', chunks, warnings };
}

// ------------------------------------------------------------------ generic

/** Accepts an array of chunks, or an object map `{ "vendor.js": 1234 | {...} }`. */
function parseGeneric(list: Json): Bundle {
  const items: Json[] = Array.isArray(list)
    ? list
    : isObj(list)
      ? Object.entries(list).map(([k, v]) => (typeof v === 'number' ? { name: k, size: v } : { name: k, ...v }))
      : [];
  const chunks = items.filter(isObj).map((c, i): Chunk => {
    const rawMods: Json[] = c.modules ?? c.children ?? [];
    const modules = rawMods.map((m, j): ChunkModule =>
      typeof m === 'string'
        ? { path: cleanPath(m), size: 0 }
        : {
            path: cleanPath(m.path ?? m.name ?? m.id ?? m.label ?? `module ${j}`),
            size: num(m.size ?? m.parsedSize ?? m.bytes ?? m.statSize),
            gzip: optNum(m.gzip ?? m.gzipSize),
          },
    );
    const files: string[] = Array.isArray(c.files) ? c.files.map(String) : c.file ? [String(c.file)] : [];
    return {
      id: String(c.id ?? c.name ?? i),
      name: String(c.name ?? c.label ?? c.file ?? c.id ?? `chunk ${i}`),
      files,
      size: num(c.size ?? c.parsedSize ?? c.bytes) || sum(modules),
      gzip: optNum(c.gzip ?? c.gzipSize),
      initial: Boolean(c.initial ?? c.entry ?? c.isEntry),
      modules,
    };
  });
  return { format: 'generic', chunks, warnings: [] };
}

// ------------------------------------------- Flutter --analyze-size / size tree

const nodeName = (n: Json): string => String(n.n ?? n.name ?? '').replace(/\\/g, '/');
const kidsOf = (n: Json): Json[] => (Array.isArray(n.children) ? n.children : []);
/** Nodes that get their own chunk even when nested (the Dart snapshot and the engine). */
const SPLIT = /Dart AOT|Flutter Engine/i;
/** App Bundle build metadata (ProGuard map, debug symbols) — never delivered to devices. */
const METADATA = /^BUNDLE-METADATA$/;
/** Children of these are the module granularity: `dart:core` → classes, `@shared` → object pools. */
const LIBRARY = /^(dart:|@)/;

function containsSplit(n: Json, depth = 0): boolean {
  if (SPLIT.test(nodeName(n))) return true;
  return depth < 4 && kidsOf(n).some((k) => containsSplit(k, depth + 1));
}

/**
 * Flutter's `flutter build <apk|appbundle|ios> --analyze-size` JSON, or any `{ n | name, value, children }` tree.
 *
 * Directory children of the root become chunks; containers holding the Dart AOT snapshot or the
 * Flutter engine (e.g. `base/lib/arm64-v8a`) are split so each of those gets its own chunk, with the
 * remaining loose files grouped. Dart library files (`*.dart`) are the module granularity.
 */
function parseSizeTree(root: Json): Bundle {
  const warnings: string[] = [];
  const declared = new WeakMap<Json, number>();
  /** Declared size; internal nodes without a value use the sum of their children. */
  const sizeOf = (n: Json): number => {
    const cached = declared.get(n);
    if (cached !== undefined) return cached;
    const own = num(n.value ?? n.size);
    const s = own > 0 ? own : kidsOf(n).reduce((t: number, k: Json) => t + sizeOf(k), 0);
    declared.set(n, s);
    return s;
  };

  const joinChild = (path: string, child: string) => {
    if (!path) return child;
    const last = path.slice(path.lastIndexOf('/') + 1);
    // Flutter repeats the parent: `package:x` → `package:x`, `package:flutter` → `package:flutter/src`.
    if (child === last) return path;
    if (child.startsWith(`${last}/`)) return path.slice(0, path.length - last.length) + child;
    return `${path}/${child}`;
  };

  const collect = (n: Json, path: string, scale: number, asLeaf: boolean, out: ChunkModule[]) => {
    const kids = kidsOf(n);
    const name = nodeName(n);
    if (asLeaf || !kids.length || name.endsWith('.dart')) {
      const size = Math.round(sizeOf(n) * scale);
      if (size > 0) out.push({ path: path || name, size });
      return;
    }
    const value = num(n.value ?? n.size);
    const kidsTotal = kids.reduce((t, k) => t + sizeOf(k), 0);
    let childScale = scale;
    if (value > 0 && kidsTotal > value) childScale = (scale * value) / kidsTotal;
    else if (value > kidsTotal) out.push({ path: `${path ? path + '/' : ''}<own data>`, size: Math.round((value - kidsTotal) * scale) });
    const leafKids = LIBRARY.test(name);
    for (const k of kids) collect(k, joinChild(path, nodeName(k)), childScale, leafKids, out);
  };

  const chunks: Chunk[] = [];
  const emit = (name: string, nodes: Json[], loose: boolean) => {
    const modules: ChunkModule[] = [];
    for (const n of nodes) {
      if (loose) {
        collect(n, nodeName(n), 1, true, modules);
        continue;
      }
      const value = num(n.value ?? n.size);
      const kidsTotal = kidsOf(n).reduce((t, k) => t + sizeOf(k), 0);
      if (value > 0 && kidsTotal > value * 1.01) {
        warnings.push(
          `${nodeName(n)}: the breakdown totals ${fmtBytes(kidsTotal)} uncompressed; module sizes are scaled to its ${fmtBytes(value)} size in the package.`,
        );
      }
      collect(n, '', 1, false, modules);
    }
    const size = nodes.reduce((t, n) => t + sizeOf(n), 0);
    chunks.push({ id: name, name, files: [], size, initial: true, modules });
  };

  const visit = (node: Json, path: string) => {
    const loose: Json[] = [];
    for (const k of kidsOf(node)) {
      const name = nodeName(k);
      const childPath = path ? `${path}/${name}` : name;
      if (node === root && METADATA.test(name)) {
        warnings.push(`Excluded ${name} (${fmtBytes(sizeOf(k))}): ProGuard map and debug symbols are not shipped to devices.`);
      } else if (SPLIT.test(name)) emit(childPath, [k], false);
      else if (containsSplit(k)) visit(k, childPath);
      else if (kidsOf(k).length) emit(childPath, [k], false);
      else loose.push(k);
    }
    if (loose.length) emit(`${path || nodeName(node) || 'root'} · other files`, loose, true);
  };
  visit(root, '');

  const isFlutter = 'precompiler-trace' in root || chunks.some((c) => SPLIT.test(c.name));
  if (isFlutter) {
    warnings.unshift(
      `Flutter size analysis${root.type ? ` (${root.type})` : ''}. Sizes are bytes in the package; Dart code is grouped by library file.`,
    );
  }
  return { format: isFlutter ? 'flutter' : 'size-tree', chunks, warnings, sharedModules: false };
}
