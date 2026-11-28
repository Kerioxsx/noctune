import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useActions } from '../engine/input';
import { play } from '../engine/sound';

/** Every piece of the interface that can be moved, by screen. */
export const MOVABLE: Record<'library' | 'player', { id: string; sel: string; label: string }[]> = {
  library: [
    { id: 'stack', sel: '.stack', label: 'Album stack' },
    { id: 'nowbar', sel: '.now-bar', label: 'Now playing' },
    { id: 'info', sel: '.info-panel', label: 'Info panel' },
    { id: 'title', sel: '.hud-title', label: 'Heading' },
    { id: 'label', sel: '.now-label', label: 'Album name' },
    { id: 'shelves', sel: '.shelf-switch', label: 'Albums / Playlists / For you' },
    { id: 'status', sel: '.status', label: 'Clock' },
  ],
  player: [
    { id: 'lyrics', sel: '.lyrics', label: 'Lyrics' },
    { id: 'controls', sel: '.controls', label: 'Controls' },
    { id: 'topline', sel: '.top-line', label: 'Song info' },
  ],
};

/** CSS that moves each piece by its saved offset (the `translate` property leaves each piece's own transforms alone). */
export function LayoutStyle() {
  const offsets = useStore((s) => s.settings.layout.offsets);
  const css = Object.values(MOVABLE)
    .flat()
    .filter((m) => offsets[m.id])
    .map((m) => `.stage ${m.sel} { translate: ${offsets[m.id].x}px ${offsets[m.id].y}px; }`)
    .join('\n');
  return <style>{css}</style>;
}

/**
 * Arrange mode: an outline over every movable piece of the current screen. Drag one to
 * move it; arrow keys nudge the selected piece (Shift for bigger steps). Esc or Done saves.
 */
export function LayoutEditor({ scale }: { scale: number }) {
  const mode = useStore((s) => s.layoutEdit);
  const offsets = useStore((s) => s.settings.layout.offsets);
  const update = useStore((s) => s.updateSettings);
  const [boxes, setBoxes] = useState<{ id: string; label: string; x: number; y: number; w: number; h: number }[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);

  // measure the pieces (after every move, so the outlines follow)
  useEffect(() => {
    if (!mode) return;
    const stage = root.current?.closest('.stage') as HTMLElement | null;
    if (!stage) return;
    const measure = () => {
      const base = stage.getBoundingClientRect();
      const out: typeof boxes = [];
      for (const m of MOVABLE[mode]) {
        const el = stage.querySelector(m.sel) as HTMLElement | null;
        if (!el || el.offsetParent === null) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        out.push({ id: m.id, label: m.label, x: (r.left - base.left) / scale, y: (r.top - base.top) / scale, w: r.width / scale, h: r.height / scale });
      }
      setBoxes(out);
    };
    measure();
    const t = window.setTimeout(measure, 450); // after transitions settle
    return () => clearTimeout(t);
  }, [mode, offsets, scale]);

  const move = (id: string, x: number, y: number) =>
    update((s) => {
      s.layout.offsets = { ...s.layout.offsets, [id]: { x: Math.round(Math.max(-1280, Math.min(1280, x))), y: Math.round(Math.max(-720, Math.min(720, y))) } };
    });
  const done = () => {
    play('confirm');
    useStore.setState({ layoutEdit: null });
  };
  const resetScreen = () => {
    play('back');
    update((s) => {
      const next = { ...s.layout.offsets };
      for (const m of MOVABLE[mode!]) delete next[m.id];
      s.layout.offsets = next;
    });
  };

  useActions(
    (a, e) => {
      if (a === 'back' || a === 'confirm') return done(), true;
      if (sel && (a === 'up' || a === 'down' || a === 'left' || a === 'right')) {
        const step = e?.shiftKey ? 20 : 4;
        const o = offsets[sel] ?? { x: 0, y: 0 };
        move(sel, o.x + (a === 'left' ? -step : a === 'right' ? step : 0), o.y + (a === 'up' ? -step : a === 'down' ? step : 0));
        return true;
      }
      return true; // nothing else happens while arranging
    },
    !!mode,
  );

  if (!mode) return null;
  return (
    <div className="layout-editor" ref={root} role="dialog" aria-label="Arrange the screen">
      {boxes.map((b) => (
        <button
          key={b.id}
          className={`layout-box${sel === b.id ? ' sel' : ''}`}
          style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
          aria-label={`Move ${b.label}. Drag, or use the arrow keys.`}
          onFocus={() => setSel(b.id)}
          onPointerDown={(e) => {
            e.preventDefault();
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            setSel(b.id);
            const o = offsets[b.id] ?? { x: 0, y: 0 };
            drag.current = { id: b.id, sx: e.clientX, sy: e.clientY, ox: o.x, oy: o.y };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            move(d.id, d.ox + (e.clientX - d.sx) / scale, d.oy + (e.clientY - d.sy) / scale);
          }}
          onPointerUp={() => (drag.current = null)}
        >
          <span>{b.label}</span>
        </button>
      ))}
      <div className="layout-bar ui-text">
        <span>Drag anything to move it · arrow keys nudge (Shift: more)</span>
        <button className="btn" onClick={resetScreen}>Reset this screen</button>
        <button className="btn primary" onClick={done}>Done</button>
      </div>
    </div>
  );
}
