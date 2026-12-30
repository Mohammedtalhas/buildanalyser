import { useMemo, useRef, useState } from 'react';
import type { Bundle } from '../lib/types';
import { compareBundles, type ChangeRow } from '../lib/compare';
import { fmtBytes, fmtDelta, fmtPctChange } from '../lib/format';
import { ChangeTreemap } from './ChangeTreemap';

export type Slot = 'before' | 'after';
export interface Report {
  name: string;
  bundle: Bundle;
}
export type Reports = Record<Slot, Report | null>;

interface Props {
  reports: Reports;
  onFile: (slot: Slot, file: File) => void;
  onSwap: () => void;
  onSample: () => void;
}

const LABEL: Record<Slot, string> = { before: 'Before', after: 'After' };

export function CompareView({ reports, onFile, onSwap, onSample }: Props) {
  const { before, after } = reports;
  return (
    <main className="dashboard">
      <div className="slots">
        <FileSlot slot="before" report={before} onFile={onFile} />
        <button type="button" className="btn" onClick={onSwap} disabled={!before && !after} aria-label="Swap before and after">
          ⇄
        </button>
        <FileSlot slot="after" report={after} onFile={onFile} />
      </div>
      {before && after ? (
        <Results before={before.bundle} after={after.bundle} />
      ) : (
        <div className="card compare-intro">
          <h2>See what changed between two builds</h2>
          <p className="muted">Add an older and a newer report from the same tool. Both stay in your browser.</p>
          <button type="button" className="btn" onClick={onSample}>
            Load sample comparison
          </button>
        </div>
      )}
    </main>
  );
}

function FileSlot({ slot, report, onFile }: { slot: Slot; report: Report | null; onFile: Props['onFile'] }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="slot" data-slot={slot}>
      <div className="slot-text">
        <strong>{LABEL[slot]}</strong>
        <span className="muted small truncate">
          {report ? `${report.name} · ${fmtBytes(report.bundle.chunks.reduce((s, c) => s + c.size, 0))}` : 'Drop a report here'}
        </span>
      </div>
      <button type="button" className="btn" onClick={() => input.current?.click()} aria-label={`Choose ${slot} file`}>
        {report ? 'Replace…' : 'Choose…'}
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(slot, f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

type Tab = 'packages' | 'modules' | 'chunks';

function Results({ before, after }: { before: Bundle; after: Bundle }) {
  const c = useMemo(() => compareBundles(before, after), [before, after]);
  // Native libraries and resources belong to no package, so open on whichever view shows the biggest change.
  const top = (rows: ChangeRow[]) => Math.abs(rows[0]?.delta ?? 0);
  const [tab, setTab] = useState<Tab>(top(c.packages) >= top(c.modules) && c.packages.length ? 'packages' : 'modules');
  const [query, setQuery] = useState('');
  const { total } = c;
  const sum = (f: (r: ChangeRow) => boolean) => c.modules.filter(f).reduce((s, r) => s + r.delta, 0);
  const q = query.trim().toLowerCase();
  const rows = c[tab].filter((r) => r.delta !== 0 && (!q || `${r.name} ${r.detail ?? ''}`.toLowerCase().includes(q)));
  const tone = (n: number) => (n > 0 ? 'grew' : n < 0 ? 'shrank' : '');

  return (
    <>
      {c.warnings.map((w) => (
        <div key={w} className="note">
          {w}
        </div>
      ))}
      <div className="deltas">
        <div className="card">
          <div className="muted small">Total size</div>
          <div className={`delta-hero ${tone(total.delta)}`}>{fmtDelta(total.delta)}</div>
          <div className="muted small">
            {fmtBytes(total.before)} → {fmtBytes(total.after)} ({fmtPctChange(total.before, total.after)})
          </div>
        </div>
        <div className="card">
          <div className="muted small">File growth</div>
          <div className="delta-hero grew">{fmtDelta(sum((r) => r.delta > 0))}</div>
          <div className="muted small">{c.modules.filter((r) => r.status === 'added').length.toLocaleString()} files added</div>
        </div>
        <div className="card">
          <div className="muted small">File savings</div>
          <div className="delta-hero shrank">{fmtDelta(sum((r) => r.delta < 0))}</div>
          <div className="muted small">{c.modules.filter((r) => r.status === 'removed').length.toLocaleString()} files removed</div>
        </div>
      </div>

      {c.areas.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>What changed</h2>
            <span className="muted small">Area = size of the change, by package or folder</span>
          </div>
          <ul className="legend">
            <li>
              <span className="swatch" style={{ background: 'var(--grow)' }} /> + Grew or added
            </li>
            <li>
              <span className="swatch" style={{ background: 'var(--shrink)' }} /> − Shrank or removed
            </li>
          </ul>
          <ChangeTreemap rows={c.areas} />
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Biggest changes</h2>
          <span className="muted small">{rows.length.toLocaleString()} changed</span>
        </div>
        <div className="filters change-filters">
          <div className="tabs" role="group" aria-label="Show changes by">
            {(['packages', 'modules', 'chunks'] as Tab[]).map((t) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t === 'modules' ? 'Files' : t === 'packages' ? 'Packages' : 'Chunks'}
              </button>
            ))}
          </div>
          <input type="search" aria-label="Filter changes" placeholder="Filter by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <ChangeTable key={tab} rows={rows} />
      </section>
      <p className="muted small footnote">
        Total size is the built output. File sizes can be measured before minification, so their changes may not add up to
        the total.
      </p>
    </>
  );
}

type SortKey = 'name' | 'before' | 'after' | 'delta';

function ChangeTable({ rows }: { rows: ChangeRow[] }) {
  const [limit, setLimit] = useState(25);
  /** The change column cycles biggest → most growth → most saved. */
  const [sort, setSort] = useState<{ key: SortKey; mode: 0 | 1 | 2 }>({ key: 'delta', mode: 0 });
  const sorted = useMemo(() => {
    const { key, mode } = sort;
    if (key === 'delta' && mode === 0) return rows;
    const dir = mode === 1 ? -1 : 1;
    return [...rows].sort((a, b) => (key === 'name' ? a.name.localeCompare(b.name) : a[key] - b[key]) * dir);
  }, [rows, sort]);
  const click = (key: SortKey) =>
    setSort((s) => {
      if (s.key !== key) return { key, mode: key === 'name' ? 2 : 1 };
      if (key === 'delta') return { key, mode: ((s.mode + 1) % 3) as 0 | 1 | 2 };
      return { key, mode: s.mode === 1 ? 2 : 1 };
    });
  const th = (key: SortKey, label: string, cls = '') => {
    const on = sort.key === key && sort.mode > 0;
    return (
      <th className={cls} aria-sort={on ? (sort.mode === 1 ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className="th-sort" onClick={() => click(key)}>
          {label}
          {on && <span aria-hidden="true">{sort.mode === 1 ? ' ↓' : ' ↑'}</span>}
        </button>
      </th>
    );
  };
  if (!rows.length) return <p className="empty-note">No changes to show.</p>;
  return (
    <>
      <div className="table-wrap">
        <table className="data-table change-table">
          <thead>
            <tr>
              {th('name', 'Name')}
              {th('before', 'Before', 'num')}
              {th('after', 'After', 'num')}
              {th('delta', 'Change', 'num')}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, limit).map((r) => (
              <tr key={r.key}>
                <td>
                  <div className="truncate" title={r.name}>
                    {r.name} {(r.status === 'added' || r.status === 'removed') && <span className="pill">{r.status}</span>}
                  </div>
                  {r.detail && <div className="muted small truncate">{r.detail}</div>}
                </td>
                <td className="num">{r.status === 'added' ? '—' : fmtBytes(r.before)}</td>
                <td className="num">{r.status === 'removed' ? '—' : fmtBytes(r.after)}</td>
                <td className={`num strong ${r.delta > 0 ? 'grew' : 'shrank'}`}>{fmtDelta(r.delta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit < rows.length && (
        <button type="button" className="btn btn-ghost show-more" onClick={() => setLimit(limit + 100)}>
          Show more ({(rows.length - limit).toLocaleString()} remaining)
        </button>
      )}
    </>
  );
}
