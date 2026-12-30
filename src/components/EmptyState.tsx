export function EmptyState({ onPick, onSample }: { onPick: () => void; onSample: () => void }) {
  return (
    <div className="empty">
      <div className="dropzone">
        <div className="dropzone-icon" aria-hidden="true">
          ⬚
        </div>
        <h2>Drop a build stats JSON file here</h2>
        <p className="muted">It is parsed in your browser and never uploaded.</p>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={onPick}>
            Choose file…
          </button>
          <button type="button" className="btn" onClick={onSample}>
            Load sample
          </button>
        </div>
      </div>

      <div className="howto">
        <h3>Generating a stats file</h3>
        <dl>
          <dt>webpack</dt>
          <dd>
            <code>npx webpack --profile --json &gt; stats.json</code>
          </dd>
          <dt>Create React App</dt>
          <dd>
            <code>npx react-scripts build --stats</code> → <code>build/bundle-stats.json</code>
          </dd>
          <dt>Next.js</dt>
          <dd>
            <code>@next/bundle-analyzer</code> with <code>analyzerMode: 'json'</code>
          </dd>
          <dt>webpack-bundle-analyzer</dt>
          <dd>
            <code>analyzerMode: 'json'</code> → <code>report.json</code>
          </dd>
          <dt>Vite / Rollup</dt>
          <dd>
            <code>rollup-plugin-visualizer</code> with <code>template: 'raw-data'</code>
          </dd>
          <dt>esbuild</dt>
          <dd>
            <code>metafile: true</code>, then write <code>result.metafile</code> to JSON
          </dd>
          <dt>Anything else</dt>
          <dd>
            <code>{'{ "chunks": [{ "name", "size", "modules": [{ "path", "size" }] }] }'}</code>
          </dd>
        </dl>
      </div>
    </div>
  );
}
