import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export interface TooltipState {
  x: number;
  y: number;
  content: ReactNode;
}

/** Cursor-following tooltip that flips to stay inside the viewport. */
export function Tooltip({ state }: { state: TooltipState | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!state || !ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    const pad = 14;
    let left = state.x + pad;
    let top = state.y + pad;
    if (left + width > window.innerWidth - 8) left = state.x - width - pad;
    if (top + height > window.innerHeight - 8) top = state.y - height - pad;
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [state]);

  if (!state) return null;
  return (
    <div ref={ref} className="tooltip" style={pos} role="tooltip">
      {state.content}
    </div>
  );
}
