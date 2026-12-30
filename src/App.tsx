import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Bundle } from './lib/types';
import { parseBundle, ParseError } from './lib/parse';
import { analyze, chunkColors } from './lib/analyze';
import { buildTree } from './lib/tree';
import { sampleStats } from './lib/sample';
import { Treemap } from './components/Treemap';
import { ChunkTable } from './components/ChunkTable';
import { Composition, Kpis } from './components/Summary';
import { Duplicates, Packages, TopModules } from './components/ModuleTables';
import { EmptyState } from './components/EmptyState';
import { ThemeToggle } from './components/ThemeToggle';

const FORMAT_LABEL: Record<Bundle['format'], string> = {
  webpack: 'webpack stats',
  'webpack-bundle-analyzer': 'webpack-bundle-analyzer report',
  esbuild: 'esbuild metafile',
  'rollup-visualizer': 'rollup-plugin-visualizer',
  flutter: 'Flutter --analyze-size',
  'size-tree': 'size tree JSON',
  generic: 'generic chunks JSON',
};

type Theme = 'system' | 'light' | 'dark';
const THEME_KEY = 'buildanalyser.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

export default function App() {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [budgetKib, setBudgetKib] = useState(244);
  const [dragging, setDragging] = useState(false);
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = document.documentElement;
    if (theme === 'system') delete el.dataset.theme;
    else el.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  // Follow the OS theme until the user picks one.
  useEffect(() => {
    const mq = window.matchMedia(DARK_QUERY);
    const update = () => setSystemDark(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const load = useCallback((raw: unknown, name: string) => {
    try {
      const b = parseBundle(raw);
      setBundle(b);
      setFileName(name);
      setSelected(null);
      setQuery('');
      setError(null);
    } catch (e) {
      setError(e instanceof ParseError ? e.message : `Could not read ${name}: ${(e as Error).message}`);
    }
  }, []);

  const readFile = useCallback(
    async (file: File) => {
      try {
        load(JSON.parse(await file.text()), file.name);
      } catch (e) {
        setError(`${file.name} is not valid JSON: ${(e as Error).message}`);
      }
    },
    [load],
  );

  // `?file=<url>` loads a stats file on start, e.g. `?file=/stats.json` for a file in the project root.
  useEffect(() => {
    const url = new URLSearchParams(window.location.search).get('file');
    if (!url) return;
    const name = url.split('/').pop() || url;
    let cancelled = false;
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => !cancelled && load(json, name))
      .catch((e) => !cancelled && setError(`Could not fetch ${url}: ${(e as Error).message}`));
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Whole window is a drop target.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const file = e.dataTransfer?.files[0];
      if (file) readFile(file);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [readFile]);

  const chunks = useMemo(() => bundle?.chunks ?? [], [bundle]);
  const colors = useMemo(() => chunkColors(chunks), [chunks]);
  const chunkNames = useMemo(() => new Map(chunks.map((c) => [c.id, c.name])), [chunks]);
  const shared = bundle?.sharedModules ?? true;
  const fullAnalysis = useMemo(() => analyze(chunks, shared), [chunks, shared]);

  const viewChunks = useMemo(() => (selected ? chunks.filter((c) => c.id === selected) : chunks), [chunks, selected]);
  const viewAnalysis = useMemo(
    () => (selected ? analyze(viewChunks, shared) : fullAnalysis),
    [selected, viewChunks, shared, fullAnalysis],
  );
  const tree = useMemo(() => buildTree(viewChunks), [viewChunks]);

  const q = query.trim().toLowerCase();
  const filteredModules = useMemo(
    () => (q ? viewAnalysis.modules.filter((m) => m.path.toLowerCase().includes(q)) : viewAnalysis.modules),
    [viewAnalysis, q],
  );
  const filteredPackages = useMemo(
    () => (q ? viewAnalysis.packages.filter((p) => p.name.toLowerCase().includes(q)) : viewAnalysis.packages),
    [viewAnalysis, q],
  );

  const dark = theme === 'system' ? systemDark : theme === 'dark';
  const selectedName = selected ? chunkNames.get(selected) : null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <h1>Build Analyser</h1>
          {bundle && (
            <span className="muted file-meta">
              <span className="mono">{fileName}</span> · {FORMAT_LABEL[bundle.format]}
            </span>
          )}
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => inputRef.current?.click()}>
            Open file…
          </button>
          <button type="button" className="btn" onClick={() => load(sampleStats, 'sample-stats.json')}>
            Sample
          </button>
          <ThemeToggle dark={dark} onToggle={() => setTheme(dark ? 'light' : 'dark')} />
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) readFile(f);
            e.target.value = '';
          }}
        />
      </header>

      {error && (
        <div className="error" role="alert">
          <strong>Couldn't load file.</strong> {error}
          <button type="button" className="btn btn-ghost" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {!bundle ? (
        <EmptyState onPick={() => inputRef.current?.click()} onSample={() => load(sampleStats, 'sample-stats.json')} />
      ) : (
        <main className="dashboard">
          {bundle.warnings.map((w) => (
            <div key={w} className="note">
              {w}
            </div>
          ))}

          <div className="filters">
            <label>
              <span>Chunk</span>
              <select value={selected ?? ''} onChange={(e) => setSelected(e.target.value || null)}>
                <option value="">All chunks ({chunks.length})</option>
                {[...chunks]
                  .sort((a, b) => b.size - a.size)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="grow">
              <span>Search</span>
              <input
                type="search"
                placeholder="Filter modules & packages, e.g. lodash"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label>
              <span>Chunk budget (KiB)</span>
              <input
                type="number"
                min={0}
                step={10}
                value={budgetKib}
                onChange={(e) => setBudgetKib(Math.max(0, Number(e.target.value) || 0))}
                className="narrow"
              />
            </label>
          </div>

          <Kpis chunks={viewChunks} analysis={viewAnalysis} />

          <section className="card">
            <div className="card-head">
              <h2>Where the bytes come from</h2>
              <span className="muted small">Unique module bytes{selectedName ? ` in ${selectedName}` : ''}</span>
            </div>
            <Composition analysis={viewAnalysis} />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Treemap</h2>
              <span className="muted small">Area = module size · click a group to zoom</span>
            </div>
            {!selected && (
              <ul className="legend legend-chunks">
                {[...chunks]
                  .sort((a, b) => b.size - a.size)
                  .map((c) => (
                    <li key={c.id}>
                      <button type="button" className="legend-btn" onClick={() => setSelected(c.id)}>
                        <span className="swatch" style={{ background: colors.get(c.id) }} />
                        {c.name}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            <Treemap tree={tree} colors={colors} chunkNames={chunkNames} />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Chunks</h2>
              <span className="muted small">Click a row to focus every panel on that chunk</span>
            </div>
            <ChunkTable
              chunks={chunks}
              colors={colors}
              selected={selected}
              onSelect={setSelected}
              budget={budgetKib * 1024}
            />
          </section>

          <Duplicates packages={viewAnalysis.packages} />

          <div className="grid-2">
            <section className="card">
              <div className="card-head">
                <h2>Largest modules</h2>
                <span className="muted small">{filteredModules.length.toLocaleString()} modules</span>
              </div>
              <TopModules modules={filteredModules} chunkNames={chunkNames} />
            </section>
            <section className="card">
              <div className="card-head">
                <h2>Packages</h2>
                <span className="muted small">{filteredPackages.length.toLocaleString()} packages</span>
              </div>
              <Packages packages={filteredPackages} chunkNames={chunkNames} />
            </section>
          </div>

          {bundle.format === 'webpack' && (
            <p className="muted small footnote">
              Chunk sizes are emitted asset sizes. Module sizes come from webpack and are pre-minification, so they
              add up to more than the chunk size.
            </p>
          )}
        </main>
      )}

      {dragging && (
        <div className="drop-overlay">
          <div>Drop JSON to analyse</div>
        </div>
      )}
    </div>
  );
}
