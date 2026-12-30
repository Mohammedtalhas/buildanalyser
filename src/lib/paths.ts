const NM = 'node_modules/';

/** Strip loader prefixes, queries and concatenation suffixes from a module identifier. */
export function cleanPath(raw: string): string {
  let p = String(raw).replace(/\\/g, '/').replace(/\u0000/g, '');
  const bang = p.lastIndexOf('!');
  if (bang !== -1) p = p.slice(bang + 1);
  p = p.replace(/ \+ \d+ modules?$/, '');
  p = p.replace(/\?.*$/, '');
  p = p.replace(/^\(webpack\)\//, 'webpack/');
  while (p.startsWith('./') || p.startsWith('../')) p = p.slice(p.indexOf('/') + 1);
  return p.replace(/^\/+/, '') || String(raw);
}

export interface PackageInfo {
  /** Package name, including scope: `@babel/runtime`. */
  name: string;
  /** Path up to and including the package dir; differs per installed copy. */
  root: string;
  /** Path inside the package. */
  rest: string;
}

/** Resolve the innermost node_modules package a path belongs to (handles nested and pnpm layouts). */
export function packageOf(path: string): PackageInfo | null {
  const idx = path.lastIndexOf(NM);
  if (idx === -1) return dartPackageOf(path);
  const after = path.slice(idx + NM.length);
  const parts = after.split('/');
  const nameParts = parts[0].startsWith('@') ? parts.slice(0, 2) : parts.slice(0, 1);
  const name = nameParts.join('/');
  if (!name) return null;
  return {
    name,
    root: path.slice(0, idx + NM.length) + name,
    rest: parts.slice(nameParts.length).join('/'),
  };
}

/** Dart `package:foo/...` segments (Flutter size analysis). */
function dartPackageOf(path: string): PackageInfo | null {
  const m = /(^|\/)package:([^/]+)/.exec(path);
  if (!m) return null;
  const end = m.index + m[0].length;
  return { name: m[2], root: path.slice(0, end), rest: path.slice(end + 1) };
}

const RUNTIME = /^(webpack\/|vite\/|__vite|commonjsHelpers|\(disabled\)|external )|(^|\/)dart:|libflutter\.so|Flutter\.framework/;

export type ModuleKind = 'app' | 'vendor' | 'runtime';

export function kindOf(path: string): ModuleKind {
  if (packageOf(path)) return 'vendor';
  if (RUNTIME.test(path)) return 'runtime';
  return 'app';
}
