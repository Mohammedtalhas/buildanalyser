import { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchy, treemap } from 'd3-hierarchy';
import type { ChangeRow } from '../lib/compare';
import { fmtBytes, fmtDelta } from '../lib/format';
import { Tooltip, type TooltipState } from './Tooltip';

const HEIGHT = 380;
const MAX_TILES = 120;

interface Tile {
  name: string;
  row?: ChangeRow;
  children?: Tile[];
}

/** Area is the size of the change; growth and savings sit in separate groups and carry +/− labels. */
export function ChangeTreemap({ rows }: { rows: ChangeRow[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState<TooltipState | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const leaves = useMemo(() => {
    if (!width) return [];
    const top = rows.slice(0, MAX_TILES);
    const group = (name: string, list: ChangeRow[]): Tile => ({ name, children: list.map((row) => ({ name: row.name, row })) });
    const data: Tile = {
      name: 'changes',
      children: [group('grew', top.filter((r) => r.delta > 0)), group('shrank', top.filter((r) => r.delta < 0))].filter(
        (g) => g.children!.length,
      ),
    };
    const root = hierarchy(data)
      .sum((d) => (d.row ? Math.abs(d.row.delta) : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    return treemap<Tile>().size([width, HEIGHT]).round(true).paddingInner(2).paddingOuter(1)(root).leaves();
  }, [rows, width]);

  return (
    <div ref={ref} className="treemap-canvas" style={{ height: HEIGHT }} onMouseLeave={() => setTip(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label="Treemap of size changes">
          {leaves.map((n) => {
            const r = n.data.row;
            if (!r) return null;
            const w = n.x1 - n.x0;
            const h = n.y1 - n.y0;
            const color = r.delta > 0 ? 'var(--grow)' : 'var(--shrink)';
            const max = Math.floor((w - 10) / 6.6);
            const label = max < 3 ? '' : r.name.length <= max ? r.name : `${r.name.slice(0, max - 1)}…`;
            const delta = fmtDelta(r.delta);
            return (
              <g
                key={r.key}
                transform={`translate(${n.x0},${n.y0})`}
                onMouseMove={(e) =>
                  setTip({
                    x: e.clientX,
                    y: e.clientY,
                    content: (
                      <>
                        <div className="tooltip-title">{r.name}</div>
                        {r.detail && <div className="tooltip-path">{r.detail}</div>}
                        <dl>
                          <dt>Before</dt>
                          <dd>{fmtBytes(r.before)}</dd>
                          <dt>After</dt>
                          <dd>{fmtBytes(r.after)}</dd>
                          <dt>Change</dt>
                          <dd>{delta}</dd>
                        </dl>
                      </>
                    ),
                  })
                }
              >
                <rect
                  width={w}
                  height={h}
                  rx={3}
                  style={{ fill: `color-mix(in oklab, ${color} 34%, var(--surface-1))`, stroke: color, strokeWidth: 1 }}
                />
                {h > 18 && label && (
                  <text x={5} y={14} className="tm-label">
                    {label}
                  </text>
                )}
                {h > 32 && delta.length <= max && (
                  <text x={5} y={28} className="tm-sub">
                    {delta}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      <Tooltip state={tip} />
    </div>
  );
}
