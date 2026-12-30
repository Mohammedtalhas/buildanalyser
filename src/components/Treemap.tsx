import { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy';
import type { TreeNode } from '../lib/tree';
import { fmtBytes, fmtPct } from '../lib/format';
import { Tooltip, type TooltipState } from './Tooltip';

const MAX_DEPTH = 3;
const HEADER = 18;
const CHAR_W = 6.4;

interface Props {
  tree: TreeNode;
  colors: Map<string, string>;
  chunkNames: Map<string, string>;
  height?: number;
}

type Rect = HierarchyRectangularNode<TreeNode>;

const fit = (text: string, width: number) => {
  const max = Math.floor((width - 8) / CHAR_W);
  if (max < 3) return '';
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
};

export function Treemap({ tree, colors, chunkNames, height = 540 }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [focusPath, setFocusPath] = useState<string[]>([]);
  const [tip, setTip] = useState<TooltipState | null>(null);

  useEffect(() => setFocusPath([]), [tree]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Resolve the focused subtree; fall back to the deepest valid ancestor.
  const trail = useMemo(() => {
    const nodes = [tree];
    for (const name of focusPath) {
      const next = nodes[nodes.length - 1].children?.find((c) => c.name === name);
      if (!next) break;
      nodes.push(next);
    }
    return nodes;
  }, [tree, focusPath]);
  const focus = trail[trail.length - 1];

  // The hovered rect no longer exists after a zoom.
  useEffect(() => setTip(null), [focus]);

  const root = useMemo(() => {
    if (!width) return null;
    const h = hierarchy(focus)
      .sum((d) => (d.children ? 0 : (d.value ?? 0)))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    return treemap<TreeNode>()
      .tile(treemapSquarify)
      .size([width, height])
      .round(true)
      .paddingInner(2)
      .paddingOuter(2)
      .paddingTop((n) => {
        if (n.depth === 0) return 2;
        const w = n.x1 - n.x0;
        const hh = n.y1 - n.y0;
        return n.depth < MAX_DEPTH && w > 48 && hh > HEADER * 2 ? HEADER : 2;
      })(h);
  }, [focus, width, height]);

  const nodes = useMemo(
    () =>
      root
        ? root
            .descendants()
            .filter((n) => n.depth > 0 && n.depth <= MAX_DEPTH && n.x1 - n.x0 >= 2 && n.y1 - n.y0 >= 2)
        : [],
    [root],
  );

  const total = root?.value ?? 0;

  const zoomInto = (n: Rect) => {
    if (!n.children) return;
    const names = n.ancestors().reverse().slice(1).map((a) => a.data.name);
    setFocusPath([...trail.slice(1).map((t) => t.name), ...names]);
  };

  const showTip = (e: React.MouseEvent, n: Rect) => {
    const d = n.data;
    const chunkRoot = n.ancestors().find((a) => a.data.kind === 'chunk');
    const size = n.value ?? 0;
    setTip({
      x: e.clientX,
      y: e.clientY,
      content: (
        <>
          <div className="tooltip-title">
            <span className="swatch" style={{ background: colors.get(d.chunkId) }} />
            {d.name}
          </div>
          {d.kind !== 'chunk' && <div className="tooltip-path">{d.path}</div>}
          <dl>
            <dt>Size</dt>
            <dd>{fmtBytes(size)}</dd>
            <dt>Of view</dt>
            <dd>{fmtPct(size, total)}</dd>
            {chunkRoot && chunkRoot !== n && (
              <>
                <dt>Of chunk</dt>
                <dd>{fmtPct(size, chunkRoot.value ?? 0)}</dd>
              </>
            )}
            <dt>Chunk</dt>
            <dd>{chunkNames.get(d.chunkId) ?? d.chunkId}</dd>
            <dt>Type</dt>
            <dd>{d.kind}</dd>
          </dl>
          {n.children && <div className="tooltip-hint">Click to zoom in</div>}
        </>
      ),
    });
  };

  return (
    <div className="treemap">
      <nav className="breadcrumb" aria-label="Treemap zoom">
        {trail.map((t, i) => (
          <span key={i}>
            {i > 0 && <span className="crumb-sep">/</span>}
            <button
              type="button"
              className="crumb"
              disabled={i === trail.length - 1}
              onClick={() => setFocusPath(focusPath.slice(0, i))}
            >
              {t.name}
            </button>
          </span>
        ))}
        <span className="muted crumb-total">{fmtBytes(total)}</span>
      </nav>
      <div ref={wrapRef} className="treemap-canvas" style={{ height }} onMouseLeave={() => setTip(null)}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`Treemap of ${focus.name}`}>
            {nodes.map((n, i) => {
              const w = n.x1 - n.x0;
              const h = n.y1 - n.y0;
              const color = colors.get(n.data.chunkId) ?? 'var(--series-other)';
              const isGroup = !!n.children && n.depth < MAX_DEPTH;
              const showHeader = isGroup && w > 48 && h > HEADER * 2;
              const label = fit(n.data.name, w);
              return (
                <g
                  key={i}
                  transform={`translate(${n.x0},${n.y0})`}
                  className={n.children ? 'tm-node tm-zoomable' : 'tm-node'}
                  onMouseMove={(e) => {
                    e.stopPropagation();
                    showTip(e, n);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    zoomInto(n);
                  }}
                >
                  <rect
                    width={w}
                    height={h}
                    rx={3}
                    style={{
                      fill: `color-mix(in oklab, ${color} ${isGroup ? 12 : 50}%, var(--surface-1))`,
                      stroke: n.depth === 1 ? color : 'var(--border-strong)',
                      strokeWidth: n.depth === 1 ? 1.5 : 0.5,
                    }}
                  />
                  {showHeader && label && (
                    <text x={6} y={13} className="tm-header">
                      {label}
                    </text>
                  )}
                  {!isGroup && h > 18 && label && (
                    <>
                      <text x={5} y={14} className="tm-label">
                        {label}
                      </text>
                      {h > 32 && w > 50 && (
                        <text x={5} y={28} className="tm-sub">
                          {fmtBytes(n.value ?? 0)}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <Tooltip state={tip} />
    </div>
  );
}
