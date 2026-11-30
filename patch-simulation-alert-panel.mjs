// patch-simulation-alert-panel.mjs
// Adds a floating SIM button to the dashboard, in SIMULATOR mode only.
//
//   * The button is round, sits on top of everything, and can be dragged anywhere (or moved with the arrow keys
//     while it has focus; Shift+arrow moves it further). Its place is remembered in this browser.
//   * Pressing it opens a panel with every alert and system banner of shared/alert_catalog.json, grouped as in the
//     catalog (Safety, Notices, Security, Advisory, System banners), and a "Jacket" picker for the jacket they land on.
//   * Pressing an alert raises it on the screen: the Alerts tab, the pop-up, the jacket card and the system banners react
//     through their normal code. Pressing it again clears it. Alerts with two levels have a Warning and a Danger button.
//     NO LIVE DATA shows the red screen (and the siren, once audio is unlocked). "Clear all" removes everything.
//   * On a LIVE or REPLAY host the button does not exist and the overlay does nothing.
//
// What it is NOT: nothing is sent to the host and nothing is saved. The simulated alerts live only in this browser tab
// (negative alert ids, so they can never mix up with the host's rows). The host's own reaction (laptop alarm sound,
// database rows, event log, CSV export) is not exercised. Acknowledge works on the screen; the host answers "not found"
// to the simulated id, which the dashboard already treats as done.
//
// New files:    dashboard/src/sim/position.ts, dashboard/src/sim/overlay.ts,
//               dashboard/src/components/SimPanel.tsx, dashboard/tests/sim_panel.test.tsx
// Edited file:  dashboard/src/components/Shell.tsx (one import and one line)
//
// Safe to run more than once. Backups go to .patch-backups/simulation-alert-panel/.
// Run from the repository root:   node patch-simulation-alert-panel.mjs
// Undo:                           node patch-simulation-alert-panel.mjs --undo
// Preview without writing:        node patch-simulation-alert-panel.mjs --dry-run

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const BACKUP_DIR = join(ROOT, '.patch-backups', 'simulation-alert-panel');
const UNDO = process.argv.includes('--undo');
const DRY = process.argv.includes('--dry-run');

if (!existsSync(join(ROOT, 'dashboard', 'src', 'components', 'Shell.tsx'))) {
  console.error('[error] dashboard/src/components/Shell.tsx not found. Run this from the repository root (the folder that contains "dashboard" and "host").');
  process.exit(1);
}

function backup(relPath) {
  const from = join(ROOT, relPath), to = join(BACKUP_DIR, relPath);
  if (DRY || !existsSync(from) || existsSync(to)) return; // keep the first backup: it is the file as it was before this patch
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log(`[backup] ${relPath} -> ${join('.patch-backups', 'simulation-alert-panel', relPath)}`);
}

// New files are written whole. An identical file is left alone; a different one is backed up first, then replaced.
function writeNew(relPath, content) {
  const full = join(ROOT, relPath);
  if (UNDO) {
    if (existsSync(full)) { if (!DRY) rmSync(full); console.log(`[undo] removed ${relPath}`); }
    return;
  }
  if (existsSync(full) && readFileSync(full, 'utf8') === content) { console.log(`[ok] ${relPath}: already up to date`); return; }
  backup(relPath);
  if (!DRY) { mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, content, 'utf8'); }
  console.log(`[${DRY ? 'would write' : 'write'}] ${relPath}`);
}

// Edits of an existing file: find -> replace (or replace -> find with --undo).
function patchFile(relPath, edits) {
  const full = join(ROOT, relPath);
  if (!existsSync(full)) { console.error(`[skip] ${relPath}: file not found`); process.exitCode = 1; return; }
  let text = readFileSync(full, 'utf8'), changed = false;
  for (const { description, find, replace } of edits) {
    const applied = text.includes(replace); // check this first: for the import edit, find is the start of replace
    if (UNDO ? !applied : applied) { console.log(`[ok] ${relPath}: ${UNDO ? 'already undone' : 'already patched'} (${description})`); continue; }
    const [from, to] = UNDO ? [replace, find] : [find, replace];
    if (!text.includes(from)) { console.error(`[warn] ${relPath}: could not find the text for "${description}". The file may have changed; this edit was skipped.`); process.exitCode = 1; continue; }
    if (text.split(from).length > 2) { console.error(`[warn] ${relPath}: "${description}" matches more than once; skipped to be safe.`); process.exitCode = 1; continue; }
    if (!changed) backup(relPath);
    text = text.replace(from, () => to);
    changed = true;
    console.log(`[${DRY ? 'would patch' : UNDO ? 'undo' : 'patch'}] ${relPath}: ${description}`);
  }
  if (changed && !DRY) writeFileSync(full, text, 'utf8');
}

const FILES = {
  'dashboard/src/sim/position.ts': String.raw`// Simulation tester: where the floating button sits and where its panel opens. Pure, apart from the two localStorage helpers.
export interface Pos { x: number; y: number }
export const FAB = 56; // the round button is 56 px (size-14)
export const MARGIN = 8;
const KEY = 'ppe.sim.pos';

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));

// Keeps the whole button inside the window.
export const clampPos = (p: Pos, vw: number, vh: number): Pos => ({ x: clamp(p.x, MARGIN, vw - FAB - MARGIN), y: clamp(p.y, MARGIN, vh - FAB - MARGIN) });

// First place: bottom left, because the alert pop-up uses the bottom right.
export const defaultPos = (vw: number, vh: number): Pos => clampPos({ x: 16, y: vh - FAB - 16 }, vw, vh);

export function loadPos(): Pos | null {
  try {
    const j = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Pos> | null;
    return j && Number.isFinite(j.x) && Number.isFinite(j.y) ? { x: Number(j.x), y: Number(j.y) } : null;
  } catch { return null; }
}
export function savePos(p: Pos): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage is blocked: the button starts at the default place next time */ }
}

// The panel opens below the button when the button is in the top half and above it otherwise, and is shifted sideways so it stays inside the window.
// left is relative to the button.
export function panelPlacement(p: Pos, vw: number, vh: number): { below: boolean; left: number; width: number; maxH: number } {
  const width = Math.max(240, Math.min(400, vw - 2 * MARGIN));
  const below = p.y + FAB / 2 < vh / 2;
  const room = below ? vh - (p.y + FAB) - 2 * MARGIN : p.y - 2 * MARGIN;
  return { below, left: clamp(p.x, MARGIN, vw - width - MARGIN) - p.x, width, maxH: Math.max(180, room) };
}
`,
  'dashboard/src/sim/overlay.ts': String.raw`// Simulation tester (SIMULATOR mode only). Lets the person press an alert and see how the dashboard reacts, without waiting for the simulator scenario.
//
// How it works: a pressed alert becomes a SimItem. The overlay writes it into the same live store the host's messages fill (a negative alert id, so it can never collide with a host row),
// and writes it again after every host message that would replace it (a snapshot or a system message). So the cards, the pop-up, the banners and the jacket colours all react
// through their normal code. Nothing is sent to the host and nothing is saved: the host's own alarm sound, database and logs are not involved.
import { createStore, type StoreApi } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { AlertBody, Banners, EpisodeBody, NodeSnap } from '../gen/ws.ts';
import type { CatalogEntry, Level } from '../alerts/catalog.ts';
import { liveStore } from '../store/live.ts';
import type { LiveState } from '../store/reducer.ts';
import { uiStore } from '../store/ui.ts';
import { wdStore, type WdState } from '../store/watchdog.ts';

export const NODELESS: readonly string[] = ['button_stuck', 'missed_event', 'unauth_alert']; // alerts that belong to no jacket
export const EPISODE_TYPES: readonly string[] = ['man_down', 'mayday'];
const FIRST_ID = -1000; // simulated ids count down from here: every press gets a fresh id, so an Acknowledge on an earlier one never hides the next

export interface SimItem {
  key: string;
  kind: 'alert' | 'banner' | 'nodata';
  type: string;
  level: Level;
  nodeId: number | null;
  alert?: AlertBody;
  episode?: EpisodeBody;
  pin?: Partial<NodeSnap>; // jacket values that fit the alert (the card text reads them)
}
export interface SimState { open: boolean; nodeId: number | null; seq: number; items: Record<string, SimItem> }
export const simStore = createStore<SimState>(() => ({ open: false, nodeId: null, seq: 0, items: {} }));
export const useSim = <T,>(pick: (s: SimState) => T): T => useStore(simStore, pick);

const isBanner = (e: CatalogEntry): boolean => e.owner === 'system_banner';
export const needsNode = (e: CatalogEntry): boolean => !isBanner(e) && !NODELESS.includes(e.type);
export const simKey = (e: CatalogEntry, nodeId: number | null): string => (isBanner(e) ? e.type : e.type + ':' + (needsNode(e) ? String(nodeId) : '-'));

// The jacket values each alert needs so the card, the chips and the jacket colours agree with it.
export function pinFor(type: string, level: Level): Partial<NodeSnap> {
  const lv = level === 'DANGER' ? 'DANGER' : 'WARNING';
  switch (type) {
    case 'co_threshold': return { co_ppm: lv === 'DANGER' ? 180 : 60, scba: 0, level: lv, co_validity: 'VALID', co_reason: null };
    case 'man_down': return { mandown: 1, level: 'DANGER' };
    case 'mayday': case 'node_danger': return { level: 'DANGER' };
    case 'scba_expired': return { scba: 0, level: lv };
    case 'heat': return { temp_c: 52 };
    case 'battery_low': return { bat_pct: 12 };
    case 'link_lost': return { link_state: 'link_lost' };
    case 'signal_lost': return { link_state: 'signal_lost' };
    case 'weak_signal': return { link_state: 'weak_signal' };
    case 'sensor_fault': return { co_validity: 'UNRELIABLE', co_reason: 'simulated sensor fault' };
    case 'co_warmup': return { co_validity: 'DERATED', co_reason: 'simulated warm-up' };
    default: return {};
  }
}

export function makeItem(e: CatalogEntry, level: Level, nodeId: number | null, id: number, now: number): SimItem {
  const key = simKey(e, nodeId);
  if (e.type === 'no_live_data') return { key, kind: 'nodata', type: e.type, level, nodeId: null };
  if (isBanner(e)) return { key, kind: 'banner', type: e.type, level, nodeId: null };
  const nid = needsNode(e) ? nodeId : null;
  const pin = nid === null ? {} : pinFor(e.type, level);
  const unauth = e.type === 'unauth_alert';
  const episode: EpisodeBody | undefined = EPISODE_TYPES.includes(e.type) && nid !== null
    ? { episode_id: id, node_id: nid, kind: e.type === 'mayday' ? 'MAYDAY' : 'MAN_DOWN', state: 'OPEN', man_down_motion_state: e.type === 'man_down' ? 'no_response' : null, resolve_reason: null, operator: null }
    : undefined;
  const alert: AlertBody = {
    alert_id: id, node_id: nid, alert_type: e.type as AlertBody['alert_type'], level, reasons: 'simulated', authenticated: unauth ? 0 : 1, episode_id: episode ? id : null,
    raised_ts: now, cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: unauth ? 1 : null, last_seen_ts: unauth ? now : null,
  };
  return { key, kind: 'alert', type: e.type, level, nodeId: nid, alert, episode, pin };
}

// Press: raise it. Press the same one again: clear it. Press the other level of the same alert: switch to that level.
export function toggleSim(e: CatalogEntry, level: Level, nodeId: number | null, sim: StoreApi<SimState> = simStore): void {
  if (needsNode(e) && nodeId === null) return; // no jacket to put it on
  const s = sim.getState(), key = simKey(e, nodeId), old = s.items[key], items = { ...s.items };
  if (old && old.level === level) { delete items[key]; sim.setState({ items }); return; }
  items[key] = makeItem(e, level, nodeId, FIRST_ID - s.seq, Date.now());
  if (isBanner(e)) uiStore.setState((u) => { const seen = { ...u.bannerSeen }; delete seen[e.type]; return { bannerSeen: seen }; }); // a closed pop-up of the same problem opens again
  sim.setState({ items, seq: s.seq + 1 });
}
export const clearSim = (sim: StoreApi<SimState> = simStore): void => sim.setState({ items: {} });

const EMPTY_BANNERS: Banners = { base_offline: false, logging_fault: false, host_gap: null, host_power: 'ac', audio_fault: false, abi_mismatch: false };
export function overlayBanners(real: Banners | null, items: SimItem[]): Banners {
  const b: Banners = { ...(real ?? EMPTY_BANNERS) };
  for (const it of items) {
    switch (it.type) {
      case 'base_offline': b.base_offline = true; break;
      case 'logging_fault': b.logging_fault = true; break;
      case 'host_gap': b.host_gap = { gap_s: 90, reason: null }; break;
      case 'host_power': b.host_power = it.level === 'WARNING' ? 'battery 15%' : 'battery'; break; // parseHostPower: any text but ok/ac is battery, a number is the percent
      case 'audio_fault': b.audio_fault = true; break;
      case 'abi_mismatch': b.abi_mismatch = true; break;
      default: break; // recovering is a flag of its own, no_live_data is the watchdog
    }
  }
  return b;
}

const sameRefs = (a: object, b: object): boolean => {
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, k = Object.keys(x);
  return k.length === Object.keys(y).length && k.every((i) => x[i] === y[i]);
};
const sameBanners = (a: Banners | null, b: Banners | null): boolean =>
  a === b || (a !== null && b !== null && a.base_offline === b.base_offline && a.logging_fault === b.logging_fault && a.host_power === b.host_power && a.audio_fault === b.audio_fault
    && a.abi_mismatch === b.abi_mismatch && a.host_gap?.gap_s === b.host_gap?.gap_s && a.host_gap?.reason === b.host_gap?.reason && (a.host_gap === null) === (b.host_gap === null));

// Starts the overlay. It runs after every change of the live store, the simulation store and the watchdog, and returns the function that stops it.
export function installSimOverlay(live: StoreApi<LiveState> = liveStore, sim: StoreApi<SimState> = simStore, wd: StoreApi<WdState> = wdStore): () => void {
  let applied = new Map<string, SimItem>(), syncing = false;
  const base: Record<number, Record<string, unknown>> = {}; // per jacket: a value as the host had it, kept from the moment the first simulated alert took that field over
  let realBanners: Banners | null = null, lastBanners: Banners | null = null, realRecovering = false, lastRecovering: boolean | null = null;

  const sync = (): void => {
    if (syncing) return;
    const s = live.getState(), items = sim.getState().items, list = Object.values(items);
    if (list.length === 0 && applied.size === 0 && lastBanners === null && lastRecovering === null) return; // nothing simulated: the host's state is left alone
    if (s.session?.mode !== 'SIMULATOR' && list.length > 0) { sim.setState({ items: {} }); return; } // not a simulator host (any more): drop everything; the nested call cleans up
    syncing = true;
    try {
      const patch: Partial<LiveState> = {};
      const removed = [...applied.values()].filter((o) => items[o.key] === undefined);

      // alerts and episodes: the host's own rows (id 0 and up) plus the simulated ones
      const alerts: Record<number, AlertBody> = {}, episodes: Record<number, EpisodeBody> = {};
      for (const [k, a] of Object.entries(s.alerts)) if (Number(k) >= 0) alerts[Number(k)] = a;
      for (const [k, e] of Object.entries(s.episodes)) if (Number(k) >= 0) episodes[Number(k)] = e;
      for (const it of list) { if (it.alert) alerts[it.alert.alert_id] = it.alert; if (it.episode) episodes[it.episode.episode_id] = it.episode; }
      if (!sameRefs(s.alerts, alerts)) patch.alerts = alerts;
      if (!sameRefs(s.episodes, episodes)) patch.episodes = episodes;

      // jacket values: pinned while an alert needs them, put back (as the host had them) when none does. A host reading overwrites them every 2 s, so they are pinned again each time.
      const pins: Record<number, Partial<NodeSnap>> = {};
      for (const it of list) if (it.nodeId !== null && it.pin) pins[it.nodeId] = { ...pins[it.nodeId], ...it.pin };
      const want: Record<number, Record<string, unknown>> = {};
      for (const [k, p] of Object.entries(pins)) {
        const id = Number(k), n = s.nodes[id];
        if (!n) continue;
        const b = base[id] ?? (base[id] = {});
        for (const f of Object.keys(p)) if (!(f in b)) b[f] = n[f as keyof NodeSnap]; // first time this field is taken over: this is the host's value
        want[id] = { ...p };
      }
      for (const [k, b] of Object.entries(base)) {
        const id = Number(k);
        for (const f of Object.keys(b)) {
          if (pins[id] && f in pins[id]) continue;
          want[id] = { ...want[id], [f]: b[f] };
          delete b[f];
        }
      }
      let nodes = s.nodes;
      for (const [k, w] of Object.entries(want)) {
        const id = Number(k), n = nodes[id] as unknown as Record<string, unknown> | undefined;
        if (!n || Object.keys(w).every((f) => n[f] === w[f])) continue;
        if (nodes === s.nodes) nodes = { ...s.nodes };
        nodes[id] = { ...nodes[id], ...w } as unknown as NodeSnap;
      }
      if (nodes !== s.nodes) patch.nodes = nodes;

      // banners and the recovering flag: copied from the host's last message, then the simulated ones on top
      if (lastBanners === null || s.banners !== lastBanners) realBanners = s.banners; // a banners object that is not the one written here came from the host
      const bItems = list.filter((i) => i.kind === 'banner');
      const wantB = bItems.length > 0 ? overlayBanners(realBanners, bItems) : realBanners;
      if (!sameBanners(s.banners, wantB)) patch.banners = wantB;
      lastBanners = bItems.length > 0 ? (patch.banners ?? s.banners) : null;
      const gone = removed.filter((o) => o.kind === 'banner' && s.bannerAck[o.type] !== undefined); // an Acknowledge of a simulated gap must not hide the next one
      if (gone.length > 0) { const ack = { ...s.bannerAck }; for (const o of gone) delete ack[o.type]; patch.bannerAck = ack; }
      if (lastRecovering === null || s.recovering !== lastRecovering) realRecovering = s.recovering;
      const rec = bItems.some((i) => i.type === 'recovering');
      if (s.recovering !== (rec ? true : realRecovering)) patch.recovering = rec ? true : realRecovering;
      lastRecovering = rec ? true : null;

      // NO LIVE DATA: the red screen and, once the audio is unlocked, the siren
      const nd = list.find((i) => i.kind === 'nodata');
      if (nd && !applied.has(nd.key)) wd.setState({ noData: true, sirenOn: true });
      else if (nd && !wd.getState().noData) wd.setState({ noData: true });
      if (!nd && removed.some((o) => o.kind === 'nodata')) wd.setState({ noData: false, sirenOn: false });

      if (Object.keys(patch).length > 0) live.setState(patch);
      applied = new Map(list.map((i) => [i.key, i]));
    } finally { syncing = false; }
  };

  const stops = [live.subscribe(sync), sim.subscribe(sync), wd.subscribe(sync)];
  sync();
  return () => { sim.setState({ items: {} }); for (const f of stops) f(); }; // stopping puts everything back first
}
`,
  'dashboard/src/components/SimPanel.tsx': String.raw`import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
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
        className="relative flex size-14 cursor-grab touch-none select-none items-center justify-center rounded-full border-2 border-white/40 bg-level-warning text-lg font-extrabold text-ink shadow-xl shadow-black/60 active:cursor-grabbing"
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
`,
  'dashboard/tests/sim_panel.test.tsx': String.raw`// @vitest-environment jsdom
// Simulation tester: the floating SIM button (SIMULATOR hosts only) that raises any alert on the screen so the reaction can be watched.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import SimPanel from '../src/components/SimPanel.tsx';
import AlertPopup from '../src/components/AlertPopup.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import { simStore } from '../src/sim/overlay.ts';
import { clampPos, panelPlacement } from '../src/sim/position.ts';
import { CATALOG } from '../src/alerts/catalog.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const SIM = { session_id: 4, started_ts: 1, mode: 'SIMULATOR', session_label: null };
const load = (session: Record<string, unknown> = SIM) => act(() => {
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ session, srv_ts: 2000 }) as unknown as ServerMessage).state);
});
const press = (id: string) => act(() => { fireEvent.click(screen.getByTestId(id)); });
const simAlerts = () => Object.values(liveStore.getState().alerts).filter((a) => a.alert_id < 0);
const openPanel = () => act(() => { fireEvent.click(screen.getByTestId('sim-fab')); });

beforeEach(() => {
  window.localStorage.clear();
  simStore.setState({ open: false, nodeId: null, seq: 0, items: {} });
  wdStore.setState({ noData: false, sirenOn: false });
  uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, tab: 'dashboard' });
});
afterEach(cleanup);

describe('simulation tester: the button', () => {
  it('is not there on a LIVE host', () => {
    load({ ...SIM, mode: 'LIVE' }); render(<SimPanel />);
    expect(screen.queryByTestId('sim-fab')).toBeNull();
  });
  it('is there on a SIMULATOR host, opens the list on a press and closes it on Close', () => {
    load(); render(<SimPanel />);
    expect(screen.queryByTestId('sim-panel')).toBeNull();
    openPanel(); expect(screen.queryByTestId('sim-panel')).not.toBeNull();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Close' })); });
    expect(screen.queryByTestId('sim-panel')).toBeNull();
  });
  it('lists every alert type of the catalog', () => {
    load(); render(<SimPanel />); openPanel();
    for (const e of CATALOG) expect(screen.queryByTestId('sim-row-' + e.type), e.type).not.toBeNull();
  });
  it('moves with the arrow keys, stays in the window and remembers its place', () => {
    load(); render(<SimPanel />);
    const box = () => screen.getByTestId('sim-widget') as HTMLElement, left = () => parseFloat(box().style.left);
    const x0 = left();
    act(() => { fireEvent.keyDown(screen.getByTestId('sim-fab'), { key: 'ArrowRight' }); });
    expect(left()).toBe(x0 + 16);
    expect(JSON.parse(window.localStorage.getItem('ppe.sim.pos') ?? 'null').x).toBe(x0 + 16);
    for (let i = 0; i < 200; i++) act(() => { fireEvent.keyDown(screen.getByTestId('sim-fab'), { key: 'ArrowLeft', shiftKey: true }); });
    expect(left()).toBe(8);
  });
  it('clamps a position into the window and puts the panel on the roomy side', () => {
    expect(clampPos({ x: -50, y: 9999 }, 1000, 600)).toEqual({ x: 8, y: 600 - 56 - 8 });
    const low = panelPlacement({ x: 900, y: 500 }, 1000, 600), high = panelPlacement({ x: 10, y: 20 }, 1000, 600);
    expect(low.below).toBe(false); expect(high.below).toBe(true);
    expect(900 + low.left + low.width).toBeLessThanOrEqual(1000 - 8); // right edge inside the window
  });
});

describe('simulation tester: pressing an alert', () => {
  it('raises a man-down alert and its episode on the chosen jacket, and a second press clears it', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-man_down-DANGER');
    const a = simAlerts();
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ alert_type: 'man_down', level: 'DANGER', node_id: 1, acknowledged_ts: null, cleared_ts: null });
    expect(liveStore.getState().episodes[a[0].alert_id]).toMatchObject({ kind: 'MAN_DOWN', state: 'OPEN', node_id: 1 });
    expect(liveStore.getState().nodes[1].mandown).toBe(1);
    expect(screen.getByTestId('sim-count').textContent).toBe('1');
    press('sim-man_down-DANGER');
    expect(simAlerts()).toHaveLength(0);
    expect(Object.keys(liveStore.getState().episodes)).toHaveLength(0);
    expect(screen.queryByTestId('sim-count')).toBeNull();
  });
  it('shows up in the alert pop-up like a host alert', () => {
    load(); render(<><SimPanel /><AlertPopup /></>); openPanel();
    press('sim-man_down-DANGER');
    expect(screen.getByTestId('alert-popup').textContent).toContain('FF-01 MAN-DOWN: no response');
  });
  it('a warning and a danger level of the same alert replace each other', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-co_threshold-WARNING'); expect(simAlerts().map((a) => a.level)).toEqual(['WARNING']);
    press('sim-co_threshold-DANGER'); expect(simAlerts().map((a) => a.level)).toEqual(['DANGER']);
    expect(liveStore.getState().nodes[1].co_ppm).toBe(180);
  });
  it('the jacket values are pinned against host readings and put back on clear', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-link_lost-DANGER'); expect(liveStore.getState().nodes[1].link_state).toBe('link_lost');
    act(() => { liveStore.setState({ nodes: { 1: { ...liveStore.getState().nodes[1], link_state: 'ok' } } }); }); // a host message writes over it
    expect(liveStore.getState().nodes[1].link_state).toBe('link_lost');
    press('sim-link_lost-DANGER'); expect(liveStore.getState().nodes[1].link_state).toBe('ok');
  });
  it('a simulated alert survives a new snapshot from the host', () => {
    load(); render(<SimPanel />); openPanel(); press('sim-heat-WARNING');
    load(); // reconnect: the snapshot replaces the alerts
    expect(simAlerts()).toHaveLength(1);
  });
  it('a system banner is laid over the host banners, kept when the host sends its own, and removed on the second press', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-base_offline-DANGER'); expect(liveStore.getState().banners?.base_offline).toBe(true);
    act(() => { liveStore.setState({ banners: { base_offline: false, logging_fault: true, host_gap: null, host_power: 'ac', audio_fault: false, abi_mismatch: false } }); });
    expect(liveStore.getState().banners).toMatchObject({ base_offline: true, logging_fault: true });
    press('sim-base_offline-DANGER');
    expect(liveStore.getState().banners).toMatchObject({ base_offline: false, logging_fault: true }); // the host's own flag stays
  });
  it('RECOVERING and NO LIVE DATA use their own switches, and go off again', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-recovering-NONE'); expect(liveStore.getState().recovering).toBe(true);
    press('sim-recovering-NONE'); expect(liveStore.getState().recovering).toBe(false);
    press('sim-no_live_data-DANGER'); expect(wdStore.getState()).toEqual({ noData: true, sirenOn: true });
    press('sim-no_live_data-DANGER'); expect(wdStore.getState()).toEqual({ noData: false, sirenOn: false });
  });
  it('Clear all removes everything, and so does a host that stops being a simulator', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-man_down-DANGER'); press('sim-audio_fault-NONE');
    expect(screen.getByTestId('sim-count').textContent).toBe('2');
    press('sim-clear-all');
    expect(simAlerts()).toHaveLength(0); expect(liveStore.getState().banners?.audio_fault).toBe(false);
    press('sim-heat-WARNING'); expect(simAlerts()).toHaveLength(1);
    load({ ...SIM, mode: 'LIVE' });
    expect(simAlerts()).toHaveLength(0); expect(Object.keys(simStore.getState().items)).toHaveLength(0);
  });
  it('an alert that belongs to no jacket needs none', () => {
    load(); render(<SimPanel />); openPanel(); press('sim-button_stuck-NONE');
    expect(simAlerts()[0]).toMatchObject({ alert_type: 'button_stuck', node_id: null });
  });
});
`,
};

for (const [rel, content] of Object.entries(FILES)) writeNew(rel, content);

patchFile('dashboard/src/components/Shell.tsx', [
  {
    description: 'import the simulation panel',
    find: `import AlertPopup from './AlertPopup.tsx'; // part 1: new alerts pop up and can be closed`,
    replace: `import AlertPopup from './AlertPopup.tsx'; // part 1: new alerts pop up and can be closed
import SimPanel from './SimPanel.tsx'; // simulation tester: the floating SIM button (SIMULATOR hosts only)`,
  },
  {
    description: 'mount the simulation panel on the live screen (outside the NO LIVE DATA condition, so a simulated outage can be switched off)',
    find: `onSilence={silence} extra={bar} />}</div>;`,
    replace: `onSilence={silence} extra={bar} />}<SimPanel /></div>;`,
  },
]);

if (process.exitCode) console.error('\nFinished with warnings: see above.');
else if (UNDO) console.log('\nUndone. The SIM button is gone.');
else if (!DRY) {
  console.log('\nDone. Next:');
  console.log('  1. cd dashboard && npm run typecheck && npm test      (the new tests are in tests/sim_panel.test.tsx)');
  console.log('  2. Start the simulation (start-simulation.bat), open the dashboard, log in.');
  console.log('  3. Look for the yellow SIM button (bottom left). Press it, then press any alert. Drag the button to move it.');
}
