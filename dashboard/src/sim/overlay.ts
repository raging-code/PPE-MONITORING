// Simulation tester (SIMULATOR mode only). Lets the person press an alert and see how the dashboard reacts, without waiting for the simulator scenario.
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
