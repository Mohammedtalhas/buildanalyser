const UNITS = ['KiB', 'MiB', 'GiB'];

export function fmtBytes(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) < 1024) return `${Math.round(n)} B`;
  let v = n;
  let i = -1;
  do {
    v /= 1024;
    i++;
  } while (Math.abs(v) >= 1024 && i < UNITS.length - 1);
  return `${v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)} ${UNITS[i]}`;
}

export function fmtPct(part: number, whole: number): string {
  if (!whole) return '0%';
  const p = (part / whole) * 100;
  return `${p < 1 && p > 0 ? p.toFixed(1) : Math.round(p)}%`;
}

/** Signed size with a real minus sign: `+1.2 MiB`, `−340 KiB`. */
export function fmtDelta(n: number): string {
  return n === 0 ? 'No change' : `${n > 0 ? '+' : '−'}${fmtBytes(Math.abs(n))}`;
}

export function fmtPctChange(before: number, after: number): string {
  if (!before) return 'new';
  const p = ((after - before) / before) * 100;
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`;
}
