import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { CATALOG, renderText, type AlertClass, type CatalogEntry, type Level } from '../alerts/catalog.ts';
import { cn } from '../lib/utils.ts';
import { clearSim, installSimOverlay, needsNode, simKey, simStore, toggleSim, useSim } from '../sim/overlay.ts';
import { clampPos, defaultPos, FAB, loadPos, panelPlacement, savePos, type Pos } from '../sim/position.ts';
import { useLive } from '../store/live.ts';
import { useUi } from '../store/ui.ts';
import { BTN } from './btn.ts';

// Simulation tester: a round button that can be dragged anywhere (arrow keys move it too) and opens a list of every alert the system can raise.
// Pressing one raises it on the screen, pressing it again clears it. Only on a SIMULATOR host. Nothing is sent to the host; see sim/overlay.ts.
// z-[60]: above Settings, Sessions and the red NO LIVE DATA screen (z-50), so a simulated NO LIVE DATA can always be switched off again.
const GROUPS: { cls: AlertClass; title: string }[] = [
  { cls: 'safety', title: 'Safety alerts' }, { cls: 'notice', title: 'Notices' }, { cls: 'security', title: 'Security' }, { cls: 'advisory', title: 'Advisory' }, { cls: 'system', title: 'System banners' },
];
const LEVEL_WORD: Record<Level, string> = { NONE: 'Notice', WARNING: 'Warning', DANGER: 'Danger' };
const BORDER: Record<Level, string> = { NONE: '', WARNING: 'border-level-warning', DANGER: 'border-level-danger' };

// A banner has one look whatever its level, except the host power one (on battery, or battery low with a percent).
const levelsOf = (e: CatalogEntry): Level[] => (e.owner === 'system_banner' && e.type !== 'host_power' ? [e.default_level] : e.allowed_levels);
function buttonWord(e: CatalogEntry, level: Level, count: number): string {
  if (count === 1) return 'Trigger';
  if (e.type === 'host_power') return level === 'WARNING' ? 'Battery 15%' : 'On battery';
  return LEVEL_WORD[level];
}

export default function SimPanel() {
  const mode = useLive((s) => s.session?.mode);
  useEffect(() => installSimOverlay(), []); // while the host is not a simulator it does nothing
  return mode === 'SIMULATOR' ? <SimWidget /> : null;
}

function SimWidget() {
  const open = useSim((s) => s.open), items = useSim((s) => s.items), simNode = useSim((s) => s.nodeId);
  const roster = useLive((s) => s.roster), selected = useUi((s) => s.selected);
  const vp = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [view, setView] = useState(vp);
  const [pos, setPos] = useState<Pos>(() => clampPos(loadPos() ?? defaultPos(window.innerWidth, window.innerHeight), window.innerWidth, window.innerHeight));
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean; last: Pos } | null>(null);
  const swallow = useRef(false); // a click that ends a drag must not open or close the panel

  useEffect(() => {
    const f = () => { setView(vp()); setPos((p) => clampPos(p, window.innerWidth, window.innerHeight)); };
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  useEffect(() => {
    if (!open) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') simStore.setState({ open: false }); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [open]);

  const jackets = roster.filter((r) => r.active);
  const nodeId = simNode !== null && jackets.some((r) => r.node_id === simNode) ? simNode : selected !== null && jackets.some((r) => r.node_id === selected) ? selected : (jackets[0]?.node_id ?? null);
  const alias = jackets.find((r) => r.node_id === nodeId)?.alias ?? 'FF-01';
  const count = Object.keys(items).length;
  const sections = useMemo(() => GROUPS.map((g) => ({ ...g, entries: CATALOG.filter((e) => e.class === g.cls).sort((a, b) => a.badge_order - b.badge_order) })).filter((g) => g.entries.length > 0), []);

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false, last: pos };
    swallow.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported: the drag still follows the pointer over the button */ }
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return; // a small wobble is still a click
    d.moved = true;
    d.last = clampPos({ x: d.ox + dx, y: d.oy + dy }, window.innerWidth, window.innerHeight);
    setPos(d.last);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) { swallow.current = true; savePos(d.last); }
  };
  const key = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 64 : 16, dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = dir[e.key];
    if (!d) return;
    e.preventDefault();
    const p = clampPos({ x: pos.x + d[0], y: pos.y + d[1] }, window.innerWidth, window.innerHeight);
    setPos(p); savePos(p);
  };

  const place = panelPlacement(pos, view.w, view.h);
  return (
    <div data-testid="sim-widget" className="fixed z-[60]" style={{ left: pos.x, top: pos.y, width: FAB, height: FAB }}>
      <button
        type="button" data-testid="sim-fab" aria-expanded={open} aria-label="Simulation tools. Press to open or close. Drag to move, or use the arrow keys."
        className="relative flex size-14 min-h-11 cursor-grab touch-none select-none items-center justify-center rounded-full border-2 border-white/40 bg-level-warning text-lg font-extrabold text-ink shadow-xl shadow-black/60 active:cursor-grabbing"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        onClick={() => { if (swallow.current) { swallow.current = false; return; } simStore.setState((s) => ({ open: !s.open })); }}
      >
        <span aria-hidden="true">SIM</span>
        {count > 0 && <span data-testid="sim-count" className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-level-danger text-sm font-bold text-white">{count}</span>}
      </button>
      {open && (
        <section
          role="dialog" aria-label="Simulate alerts" data-testid="sim-panel"
          className="sleek-scroll absolute space-y-3 overflow-y-auto rounded-3xl border border-line bg-surface p-4 text-fg shadow-2xl shadow-black/60"
          style={{ width: place.width, left: place.left, maxHeight: place.maxH, ...(place.below ? { top: FAB + 8 } : { bottom: FAB + 8 }) }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-lg font-bold">Simulate alerts</h2>
            <span className="flex gap-2">
              <button type="button" data-testid="sim-clear-all" className={BTN} disabled={count === 0} onClick={() => clearSim()}>Clear all</button>
              <button type="button" className={BTN} onClick={() => simStore.setState({ open: false })}>Close</button>
            </span>
          </div>
          <p className="m-0 text-sm text-muted">Test only. Press an alert to raise it on this screen, press it again to clear it. Nothing is sent to the host or saved.</p>
          <label className="flex items-center gap-3 text-base font-semibold">
            Jacket
            <select data-testid="sim-node" className="min-h-11 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-base text-fg" value={nodeId ?? ''} disabled={jackets.length === 0}
              onChange={(e) => simStore.setState({ nodeId: Number(e.target.value) })}>
              {jackets.length === 0 && <option value="">No jackets</option>}
              {jackets.map((r) => <option key={r.node_id} value={r.node_id}>{r.alias}</option>)}
            </select>
          </label>
          {sections.map((g) => (
            <div key={g.cls} className="space-y-2">
              <h3 className="m-0 text-base font-bold text-muted">{g.title}</h3>
              <ul className="m-0 list-none space-y-2 p-0">
                {g.entries.map((e) => {
                  const levels = levelsOf(e), on = items[simKey(e, nodeId)], label = renderText(e, { alias, co_ppm: 60, temp_c: 52, bat_pct: 12, gap_s: 90, pct: 15 });
                  return (
                    <li key={e.type} data-testid={'sim-row-' + e.type} className="space-y-2 rounded-2xl border border-line bg-surface-2 p-3">
                      <p className="m-0 text-base font-semibold">{label}</p>
                      <div className="flex flex-wrap gap-2">
                        {levels.map((lv) => {
                          const active = on?.level === lv, blocked = needsNode(e) && nodeId === null;
                          return (
                            <button
                              key={lv} type="button" data-testid={'sim-' + e.type + '-' + lv} aria-pressed={active} disabled={blocked}
                              aria-label={(active ? 'Clear ' : 'Simulate ') + label + (levels.length > 1 ? ' (' + LEVEL_WORD[lv] + ')' : '')}
                              className={cn(BTN, 'border-2', BORDER[lv], active && 'bg-accent text-ink hover:bg-accent')}
                              onClick={() => toggleSim(e, lv, nodeId)}
                            >{active ? 'On: press to clear' : buttonWord(e, lv, levels.length)}</button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
