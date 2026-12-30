import { useMemo, useState } from 'react';
import type { Chunk } from '../lib/types';
import { fmtBytes, fmtPct } from '../lib/format';
import { StatusBadge } from './Summary';

type SortKey = 'name' | 'size' | 'modules';

interface Props {
  chunks: Chunk[];
  colors: Map<string, string>;
  selected: string | null;
  onSelect: (id: string | null) => void;
  budget: number;
}

export function ChunkTable({ chunks, colors, selected, onSelect, budget }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'size', dir: -1 });
  const total = chunks.reduce((s, c) => s + c.size, 0);
  const max = Math.max(...chunks.map((c) => c.size), 1);
  const hasGzip = chunks.some((c) => c.gzip != null);

  const rows = useMemo(() => {
    const val = (c: Chunk) => (sort.key === 'name' ? c.name : sort.key === 'size' ? c.size : c.modules.length);
    return [...chunks].sort((a, b) => {
      const av = val(a);
      const bv = val(b);
      return (typeof av === 'string' ? av.localeCompare(bv as string) : av - (bv as number)) * sort.dir;
    });
  }, [chunks, sort]);

  const header = (key: SortKey, label: string, cls = '') => (
    <th className={cls} aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        className="th-sort"
        onClick={() => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : key === 'name' ? 1 : -1 }))}
      >
        {label}
        {sort.key === key && <span aria-hidden="true">{sort.dir === 1 ? ' ↑' : ' ↓'}</span>}
      </button>
    </th>
  );

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {header('name', 'Chunk')}
            <th>Load</th>
            {header('modules', 'Modules', 'num')}
            {header('size', 'Size', 'num')}
            {hasGzip && <th className="num">Gzip</th>}
            <th className="bar-col">Share</th>
            <th>Budget</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const over = budget > 0 && c.size > budget;
            return (
              <tr
                key={c.id}
                className={selected === c.id ? 'row-selected' : 'row-clickable'}
                onClick={() => onSelect(selected === c.id ? null : c.id)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(selected === c.id ? null : c.id);
                  }
                }}
              >
                <td>
                  <div className="chunk-name">
                    <span className="swatch" style={{ background: colors.get(c.id) }} />
                    <span>{c.name}</span>
                  </div>
                  {c.files.length > 0 && <div className="muted small mono truncate">{c.files.join(', ')}</div>}
                </td>
                <td>
                  <span className={c.initial ? 'pill pill-initial' : 'pill'}>{c.initial ? 'initial' : 'async'}</span>
                </td>
                <td className="num">{c.modules.length.toLocaleString()}</td>
                <td className="num strong">{fmtBytes(c.size)}</td>
                {hasGzip && <td className="num">{c.gzip != null ? fmtBytes(c.gzip) : '—'}</td>}
                <td className="bar-col">
                  <div className="bar-cell">
                    <div className="bar-track">
                      <div className="bar" style={{ width: `${(c.size / max) * 100}%`, background: colors.get(c.id) }} />
                    </div>
                    <span className="muted small">{fmtPct(c.size, total)}</span>
                  </div>
                </td>
                <td>{budget > 0 && (over ? <StatusBadge kind="serious" label="Over" /> : <StatusBadge kind="good" label="OK" />)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
