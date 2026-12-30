import type { Chunk } from '../lib/types';
import type { Analysis } from '../lib/analyze';
import { fmtBytes, fmtPct } from '../lib/format';

interface Props {
  chunks: Chunk[];
  analysis: Analysis;
}

export function Kpis({ chunks, analysis }: Props) {
  const total = chunks.reduce((s, c) => s + c.size, 0);
  const gzip = chunks.every((c) => c.gzip != null) ? chunks.reduce((s, c) => s + (c.gzip ?? 0), 0) : null;
  const initial = chunks.filter((c) => c.initial).reduce((s, c) => s + c.size, 0);
  const largest = chunks.reduce<Chunk | null>((m, c) => (!m || c.size > m.size ? c : m), null);
  const dupes = analysis.packages.filter((p) => p.roots.length > 1).length;

  const tiles = [
    { label: 'Total size', value: fmtBytes(total), sub: gzip != null ? `${fmtBytes(gzip)} gzip` : `${chunks.length} chunks` },
    chunks.every((c) => c.initial)
      ? { label: 'Chunks', value: String(chunks.length), sub: `avg ${fmtBytes(total / Math.max(chunks.length, 1))}` }
      : { label: 'Initial load', value: fmtBytes(initial), sub: `${fmtPct(initial, total)} of total · ${chunks.filter((c) => c.initial).length} chunks` },
    { label: 'Largest chunk', value: largest ? fmtBytes(largest.size) : '—', sub: largest?.name ?? '' },
    { label: 'Modules', value: analysis.modules.length.toLocaleString(), sub: `${analysis.packages.length} packages` },
    {
      label: 'From packages',
      value: fmtPct(analysis.composition.vendor, analysis.moduleBytes),
      sub: `${fmtBytes(analysis.composition.vendor)} of module bytes`,
    },
    { label: 'Duplicate packages', value: String(dupes), sub: dupes ? 'multiple installed copies' : 'none found', warn: dupes > 0 },
  ];

  return (
    <div className="kpis">
      {tiles.map((t) => (
        <div key={t.label} className="kpi">
          <div className="kpi-label">{t.label}</div>
          <div className="kpi-value">
            {t.value}
            {t.warn && <StatusBadge kind="serious" label="Check" />}
          </div>
          <div className="kpi-sub" title={t.sub}>
            {t.sub}
          </div>
        </div>
      ))}
    </div>
  );
}

const SEGMENTS = [
  { key: 'app', label: 'Your code & assets', color: 'var(--series-1)' },
  { key: 'vendor', label: 'Packages', color: 'var(--series-2)' },
  { key: 'runtime', label: 'Runtime & SDK', color: 'var(--series-3)' },
] as const;

/** 100% stacked bar of module bytes by origin. */
export function Composition({ analysis }: { analysis: Analysis }) {
  const total = analysis.moduleBytes;
  if (!total) return null;
  const segs = SEGMENTS.filter((s) => analysis.composition[s.key] > 0);
  return (
    <div className="composition">
      <div className="composition-bar" role="img" aria-label="Module bytes by origin">
        {segs.map((s) => (
          <div
            key={s.key}
            className="composition-seg"
            style={{ flexGrow: analysis.composition[s.key], background: s.color }}
            title={`${s.label}: ${fmtBytes(analysis.composition[s.key])}`}
          />
        ))}
      </div>
      <ul className="legend">
        {segs.map((s) => (
          <li key={s.key}>
            <span className="swatch" style={{ background: s.color }} />
            {s.label}
            <strong>{fmtBytes(analysis.composition[s.key])}</strong>
            <span className="muted">{fmtPct(analysis.composition[s.key], total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatusBadge({ kind, label }: { kind: 'serious' | 'good' | 'warning'; label: string }) {
  const icon = kind === 'good' ? '✓' : '▲';
  return (
    <span className={`status status-${kind}`}>
      <span aria-hidden="true">{icon}</span>
      {label}
    </span>
  );
}
