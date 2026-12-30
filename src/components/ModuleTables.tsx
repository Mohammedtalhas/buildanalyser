import { useState } from 'react';
import type { ModuleRow, PackageRow } from '../lib/analyze';
import { fmtBytes, fmtPct } from '../lib/format';
import { StatusBadge } from './Summary';

const PAGE = 25;

function SizeBar({ value, max }: { value: number; max: number }) {
  return (
    <div className="bar-track">
      <div className="bar" style={{ width: `${(value / max) * 100}%`, background: 'var(--series-1)' }} />
    </div>
  );
}

function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <button type="button" className="btn btn-ghost show-more" onClick={onMore}>
      Show more ({(total - shown).toLocaleString()} remaining)
    </button>
  );
}

export function TopModules({ modules, chunkNames }: { modules: ModuleRow[]; chunkNames: Map<string, string> }) {
  const [limit, setLimit] = useState(PAGE);
  if (!modules.length) return <p className="empty-note">No modules match.</p>;
  const max = modules[0].size || 1;
  const total = modules.reduce((s, m) => s + m.size, 0);
  return (
    <>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Module</th>
              <th className="num">Size</th>
              <th className="bar-col">Share</th>
            </tr>
          </thead>
          <tbody>
            {modules.slice(0, limit).map((m) => (
              <tr key={`${m.path}|${m.chunkIds.join()}`}>
                <td>
                  <div className="mono truncate" title={m.path}>
                    {m.path}
                  </div>
                  <div className="muted small truncate">
                    {m.pkg && <span className="pill">{m.pkg}</span>}{' '}
                    {m.chunkIds.map((id) => chunkNames.get(id) ?? id).join(', ')}
                    {m.chunkIds.length > 1 && ` · in ${m.chunkIds.length} chunks`}
                  </div>
                </td>
                <td className="num strong">{fmtBytes(m.size)}</td>
                <td className="bar-col">
                  <div className="bar-cell">
                    <SizeBar value={m.size} max={max} />
                    <span className="muted small">{fmtPct(m.size, total)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ShowMore shown={limit} total={modules.length} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  );
}

export function Packages({ packages, chunkNames }: { packages: PackageRow[]; chunkNames: Map<string, string> }) {
  const [limit, setLimit] = useState(PAGE);
  if (!packages.length) return <p className="empty-note">No node_modules packages match.</p>;
  const max = packages[0].size || 1;
  const total = packages.reduce((s, p) => s + p.size, 0);
  return (
    <>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Package</th>
              <th className="num">Size</th>
              <th className="bar-col">Share</th>
            </tr>
          </thead>
          <tbody>
            {packages.slice(0, limit).map((p) => (
              <tr key={p.name}>
                <td>
                  <div className="pkg-name">
                    <span className="mono">{p.name}</span>
                    {p.roots.length > 1 && <StatusBadge kind="serious" label={`${p.roots.length} copies`} />}
                  </div>
                  <div className="muted small truncate" title={p.roots.join('\n')}>
                    {p.modules} module{p.modules === 1 ? '' : 's'} · {p.chunkIds.map((id) => chunkNames.get(id) ?? id).join(', ')}
                  </div>
                </td>
                <td className="num strong">{fmtBytes(p.size)}</td>
                <td className="bar-col">
                  <div className="bar-cell">
                    <SizeBar value={p.size} max={max} />
                    <span className="muted small">{fmtPct(p.size, total)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ShowMore shown={limit} total={packages.length} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  );
}

export function Duplicates({ packages }: { packages: PackageRow[] }) {
  const dupes = packages.filter((p) => p.roots.length > 1);
  if (!dupes.length) return null;
  return (
    <div className="callout">
      <div className="callout-title">
        <StatusBadge kind="serious" label="Duplicate packages" />
        <span className="muted">The same package is bundled from more than one install location. Dedupe or align versions.</span>
      </div>
      <ul className="dupe-list">
        {dupes.map((p) => (
          <li key={p.name}>
            <strong className="mono">{p.name}</strong> <span className="muted">· {fmtBytes(p.size)} total</span>
            <ul>
              {p.roots.map((r) => (
                <li key={r} className="mono small">
                  {r}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
