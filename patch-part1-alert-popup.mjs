// patch-part1-alert-popup.mjs   (Part 1 of 5)
// Alerts pop-up: when an open alert, estimate or system problem is new, a panel pops up at the bottom right.
// The commander or user closes it with "Close" (or "Close all").
//   - An alert card: Close = Minimize. It moves to the chips at the top (the existing minimized section) and comes back
//     by itself when the card gets a new alert or a higher level (the existing card signature rule).
//   - A system problem (banner): Close only hides the pop-up. The banner stays in "System problems" in the Alerts column.
// Not shown: cleared items, items someone already acknowledged, and anything under the red NO LIVE DATA screen.
//
// Touches the dashboard only. No host, no database, no schema change.
//   edits : dashboard/src/store/ui.ts, dashboard/src/components/Shell.tsx
//   new   : dashboard/src/alerts/popup.ts, dashboard/src/components/AlertPopup.tsx, dashboard/tests/alert_popup.test.tsx
// Safe to run more than once. Backups go to .patch-backups/part1-alert-popup/
//
// Run from the repository root:   node patch-part1-alert-popup.mjs
// Undo:                           node patch-part1-alert-popup.mjs --revert
// Then check (in dashboard/):     npx tsc --noEmit && npx vitest run

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const TAG = 'part1-alert-popup';
const BACKUP_DIR = join(ROOT, '.patch-backups', TAG);
const REVERT = process.argv.includes('--revert');
let problems = 0;

const EDITS = {
  'dashboard/src/store/ui.ts': [
    {
      description: 'UiState: add bannerSeen',
      find: "  dismissed: Record<number, true>;\n}",
      replace: "  dismissed: Record<number, true>;\n  bannerSeen: Record<string, string>; // system problem kind -> its text when the pop-up for it was closed; a changed text pops up again\n}",
    },
    {
      description: 'uiStore: start with bannerSeen empty',
      find: "minimized: {}, dismissed: {} }));",
      replace: "minimized: {}, dismissed: {}, bannerSeen: {} }));",
    },
    {
      description: 'add seeBanner action',
      find: "export const dismissAlerts = (ids: number[]) => uiStore.setState((s) => ({ dismissed: { ...s.dismissed, ...Object.fromEntries(ids.map((i) => [i, true as const])) } }));",
      replace: "export const dismissAlerts = (ids: number[]) => uiStore.setState((s) => ({ dismissed: { ...s.dismissed, ...Object.fromEntries(ids.map((i) => [i, true as const])) } }));\nexport const seeBanner = (kind: string, text: string) => uiStore.setState((s) => ({ bannerSeen: { ...s.bannerSeen, [kind]: text } })); // closes the pop-up of a system problem only; the problem stays listed",
    },
  ],
  'dashboard/src/components/Shell.tsx': [
    {
      description: 'import AlertPopup',
      find: "import ReplayBar from './ReplayBar.tsx'; // S7-5b: Pause and Resume of a REPLAY host",
      replace: "import ReplayBar from './ReplayBar.tsx'; // S7-5b: Pause and Resume of a REPLAY host\nimport AlertPopup from './AlertPopup.tsx'; // part 1: new alerts pop up and can be closed",
    },
    {
      description: 'mount AlertPopup next to LiveScreen',
      find: "<LiveScreen chipsInStrip fetchFn={fetchFn} />{wd.noData &&",
      replace: "<LiveScreen chipsInStrip fetchFn={fetchFn} />{!wd.noData && <AlertPopup />}{wd.noData &&",
    },
  ],
};

// ---------------------------------------------------------------------------------------------------------------
// New files. NOTE: the sources below use no template literals on purpose, so this script holds them as plain text.
// ---------------------------------------------------------------------------------------------------------------
const POPUP_TS = String.raw`// Part 1: which open items pop up (pure: no DOM, no store).
// An item pops up when it is open, nobody acknowledged it and it has not been closed. An alert card is closed by minimizing it
// (the signature changes with a new raise or a higher level, so it pops up again); a system problem is closed by remembering its text.
import type { NodeSnap } from '../gen/ws.ts';
import type { BannerView } from './banners.ts';
import { LEVEL_RANK, type Level } from './catalog.ts';
import { lineText, type Card } from './group.ts';
import { levelView } from './style.ts';

export interface PopupItem { id: string; source: 'card' | 'banner'; key: string; sig: string; level: Level; icon: string; heading: string; text: string; extra: number }
export const MAX_POPUP = 4; // items drawn at once; "Close all" still closes the rest

const wordOf = (c: Card): string => (c.kind === 'unauth' ? 'UNVERIFIED' : c.kind === 'slim' ? 'ESTIMATE' : levelView(c.level).word);
const waiting = (c: Card) => c.lines.filter((l) => !l.cleared && l.alert.acknowledged_ts === null);

export function popupItems(cards: Card[], slim: Card[], banners: BannerView[], minimized: Record<string, string>, bannerSeen: Record<string, string>, nodes: Record<number, NodeSnap>): PopupItem[] {
  const out: PopupItem[] = [];
  for (const c of [...cards, ...slim]) {
    const open = waiting(c);
    if (open.length === 0 || minimized[c.key] === c.sig) continue;
    out.push({ id: 'card:' + c.key, source: 'card', key: c.key, sig: c.sig, level: c.level, icon: levelView(c.level).icon, heading: wordOf(c), text: lineText(open[0].alert, c.node_id === null ? undefined : nodes[c.node_id]), extra: open.length - 1 });
  }
  for (const b of banners) {
    if (b.acked || bannerSeen[b.kind] === b.text) continue;
    out.push({ id: 'banner:' + b.kind, source: 'banner', key: b.kind, sig: b.text, level: b.level, icon: levelView(b.level).icon, heading: levelView(b.level).word, text: b.text, extra: 0 });
  }
  return out.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]); // stable: danger first, then the order above
}
`;

const POPUP_TSX = String.raw`import { useMemo } from 'react';
import { overlayAcks } from '../alerts/ack.ts';
import { bannersFor } from '../alerts/banners.ts';
import { buildCards } from '../alerts/group.ts';
import { MAX_POPUP, popupItems, type PopupItem } from '../alerts/popup.ts';
import { trayOrder } from '../alerts/rules.ts';
import { levelView } from '../alerts/style.ts';
import { cn } from '../lib/utils.ts';
import { useLive } from '../store/live.ts';
import { useWd } from '../store/watchdog.ts';
import { minimizeCard, seeBanner, useUi } from '../store/ui.ts';
import { useAcks } from '../store/actions.ts';

// Part 1: new alerts pop up at the bottom right, away from the buttons at the top. It does not dim the page and takes no focus, so the commander keeps working.
// Close on an alert card minimizes it (it waits as a chip at the top). Close on a system problem hides the pop-up only; the problem stays in the Alerts column.
// z-40: under Settings, Sessions and the red NO LIVE DATA screen (z-50).
const BTN = 'min-h-11 shrink-0 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3';

export default function AlertPopup() {
  const alerts = useLive((s) => s.alerts), nodes = useLive((s) => s.nodes), acks = useAcks((s) => s.acks), recovering = useLive((s) => s.recovering), banners = useLive((s) => s.banners), bannerAck = useLive((s) => s.bannerAck);
  const dismissed = useUi((s) => s.dismissed), minimized = useUi((s) => s.minimized), bannerSeen = useUi((s) => s.bannerSeen), noData = useWd((s) => s.noData);
  const items = useMemo(() => {
    const v = buildCards(trayOrder(overlayAcks(Object.values(alerts), acks), new Set(Object.keys(dismissed).map(Number))));
    return popupItems(v.cards, v.slim, bannersFor({ recovering, banners, bannerAck }), minimized, bannerSeen, nodes);
  }, [alerts, acks, dismissed, minimized, bannerSeen, recovering, banners, bannerAck, nodes]);
  if (noData || items.length === 0) return null;
  const close = (i: PopupItem) => (i.source === 'card' ? minimizeCard(i.key, i.sig) : seeBanner(i.key, i.sig));
  const shown = items.slice(0, MAX_POPUP), hidden = items.length - shown.length;
  return (
    <section aria-label="New alerts" aria-live="assertive" data-testid="alert-popup" className="pop fixed bottom-4 right-4 z-40 w-[min(28rem,calc(100vw-2rem))] space-y-3 rounded-3xl border border-line bg-surface p-4 text-fg shadow-2xl shadow-black/50">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-bold">New alerts ({items.length})</h2>
        {items.length > 1 && <button type="button" data-testid="popup-close-all" className={BTN} onClick={() => items.forEach(close)}>Close all</button>}
      </div>
      <ul className="m-0 list-none space-y-2 p-0">
        {shown.map((i) => (
          <li key={i.id} data-testid={'popup-' + i.id} data-level={i.level} className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="m-0"><span className={cn('rounded-lg px-2 py-0.5 text-sm font-bold', i.source === 'card' && i.level === 'NONE' ? 'bg-surface-3 text-fg' : levelView(i.level).box)}><span aria-hidden="true">{i.icon} </span>{i.heading}</span></p>
              <p className="m-0 text-base font-semibold">{i.text}{i.extra > 0 && <span className="ml-2 text-sm font-normal text-muted">+{i.extra} more</span>}</p>
            </div>
            <button type="button" className={BTN} aria-label={'Close alert: ' + i.heading} onClick={() => close(i)}>Close</button>
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="m-0 text-sm text-muted">+{hidden} more. Close one to see the next.</p>}
    </section>
  );
}
`;

const POPUP_TEST = String.raw`// @vitest-environment jsdom
// Part 1: the alerts pop-up. A new open alert, estimate or system problem pops up; Close minimizes a card (a chip at the top) or hides the pop-up of a system problem.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import LiveScreen from '../src/components/LiveScreen.tsx';
import AlertPopup from '../src/components/AlertPopup.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import { buildCards } from '../src/alerts/group.ts';
import { trayOrder } from '../src/alerts/rules.ts';
import { popupItems } from '../src/alerts/popup.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const node = (id: number, level = 'NORMAL') => ({ node_id: id, alias: 'FF-0' + id, last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0,
  level, link_state: 'ok', status2: 0, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null });
const alertBody = (id: number, type: string, level: string, nodeId: number, over: Record<string, unknown> = {}) => ({ alert_id: id, node_id: nodeId, alert_type: type, level, reasons: null, authenticated: 1, episode_id: null,
  raised_ts: 1000 + id, cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: null, last_seen_ts: null, ...over });
const BAN = { base_offline: false, logging_fault: false, host_gap: null, host_power: 'ok', audio_fault: false, abi_mismatch: false };
const load = (over: Record<string, unknown> = {}, nodes = [node(1), node(2)]) => act(() => {
  const roster = nodes.map((n) => ({ node_id: n.node_id, alias: n.alias, active: 1 }));
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ srv_ts: 2000, roster, nodes, ...over }) as unknown as ServerMessage).state);
});
const screenUnderTest = () => render(<><LiveScreen /><AlertPopup /></>); // LiveScreen draws the chips of minimized cards itself
beforeEach(() => { wdStore.setState({ noData: false, sirenOn: false }); uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, tab: 'dashboard' }); });
afterEach(cleanup);

describe('the alerts pop-up', () => {
  it('does not show when nothing is open', () => {
    load(); screenUnderTest();
    expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
  it('a new danger alert pops up with its word and text', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    const p = screen.getByTestId('alert-popup'); expect(p.textContent).toContain('DANGER'); expect(p.textContent).toContain('FF-02'); expect(p.textContent).toContain('New alerts (1)');
  });
  it('Close minimizes the card: the pop-up goes, a chip appears and the card leaves the tray', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    fireEvent.click(within(screen.getByTestId('alert-popup')).getByRole('button', { name: /Close alert/ }));
    expect(screen.queryByTestId('alert-popup')).toBeNull(); expect(screen.getByTestId('chip-n2')).toBeTruthy(); expect(screen.queryByTestId('card-n2')).toBeNull();
  });
  it('a closed card pops up again when it gets a new alert (new signature)', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    fireEvent.click(within(screen.getByTestId('alert-popup')).getByRole('button', { name: /Close alert/ })); expect(screen.queryByTestId('alert-popup')).toBeNull();
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2), alertBody(9, 'co_danger', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]);
    expect(screen.getByTestId('alert-popup')).toBeTruthy();
  });
  it('an alert somebody already acknowledged does not pop up', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2, { acknowledged_ts: 1500, acknowledged_by: 'op' })] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
  it('a system problem pops up; Close hides the pop-up but the problem stays listed', () => {
    load({ banners: { ...BAN, base_offline: true } }); screenUnderTest();
    expect(screen.getByTestId('popup-banner:base_offline').textContent).toContain('BASE OFFLINE');
    fireEvent.click(within(screen.getByTestId('alert-popup')).getByRole('button', { name: /Close alert/ }));
    expect(screen.queryByTestId('alert-popup')).toBeNull(); expect(screen.getByTestId('banner-base_offline')).toBeTruthy();
  });
  it('Close all closes every item at once', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)], banners: { ...BAN, base_offline: true } }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    expect(screen.getByTestId('alert-popup').textContent).toContain('New alerts (2)');
    fireEvent.click(screen.getByTestId('popup-close-all')); expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
  it('under the red NO LIVE DATA screen there is no pop-up', () => {
    load({ banners: { ...BAN, base_offline: true } }); act(() => wdStore.setState({ noData: true, sirenOn: true })); screenUnderTest();
    expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
});

describe('popupItems (pure)', () => {
  const nodes = { 2: node(2, 'DANGER') } as unknown as Record<number, never>;
  const view = () => buildCards(trayOrder([alertBody(2, 'man_down', 'DANGER', 2), alertBody(3, 'co_warning', 'WARNING', 2, { cleared_ts: 1900 })] as never, new Set()));
  it('lists an open card, and nothing once its signature is minimized', () => {
    const v = view(), c = v.cards[0];
    expect(popupItems(v.cards, v.slim, [], {}, {}, nodes)).toHaveLength(1);
    expect(popupItems(v.cards, v.slim, [], { [c.key]: c.sig }, {}, nodes)).toHaveLength(0);
    expect(popupItems(v.cards, v.slim, [], { [c.key]: 'old' }, {}, nodes)).toHaveLength(1);
  });
  it('orders danger before a notice', () => {
    const v = view(), b = { kind: 'host_gap' as const, text: 'gap', level: 'NONE' as const, ackable: true, acked: false };
    const items = popupItems(v.cards, v.slim, [b], {}, {}, nodes);
    expect(items.map((i) => i.level)).toEqual(['DANGER', 'NONE']);
  });
  it('skips an acknowledged banner and one whose text was already closed', () => {
    const v = view(), b = { kind: 'logging_fault' as const, text: 'fault', level: 'WARNING' as const, ackable: true, acked: false };
    expect(popupItems([], [], [{ ...b, acked: true }], {}, {}, nodes)).toHaveLength(0);
    expect(popupItems([], [], [b], {}, { logging_fault: 'fault' }, nodes)).toHaveLength(0);
    expect(popupItems([], [], [b], {}, { logging_fault: 'older text' }, nodes)).toHaveLength(1);
    expect(v.cards.length).toBe(1);
  });
});
`;

const NEW_FILES = {
  'dashboard/src/alerts/popup.ts': POPUP_TS,
  'dashboard/src/components/AlertPopup.tsx': POPUP_TSX,
  'dashboard/tests/alert_popup.test.tsx': POPUP_TEST,
};

// ---------------------------------------------------------------------------------------------------------------
const rel = (p) => join(ROOT, p);
const backupOf = (p) => join(BACKUP_DIR, p);

function revert() {
  for (const p of Object.keys(EDITS)) {
    if (existsSync(backupOf(p))) { copyFileSync(backupOf(p), rel(p)); console.log('[revert] restored ' + p); }
    else console.log('[skip] no backup for ' + p + ' (nothing to restore)');
  }
  for (const p of Object.keys(NEW_FILES)) if (existsSync(rel(p))) { rmSync(rel(p)); console.log('[revert] removed ' + p); }
}

function patchFile(p, edits) {
  if (!existsSync(rel(p))) { console.error('[FAIL] ' + p + ': file not found. Run this from the repository root.'); problems++; return; }
  let text = readFileSync(rel(p), 'utf8');
  const crlf = text.includes('\r\n'); if (crlf) text = text.replace(/\r\n/g, '\n'); // Windows checkouts
  const before = text;
  for (const { description, find, replace } of edits) {
    if (text.includes(replace)) { console.log('[ok] ' + p + ': already applied (' + description + ')'); continue; }
    const n = text.split(find).length - 1;
    if (n !== 1) { console.error('[FAIL] ' + p + ': "' + description + '" found ' + n + ' times (expected 1). The file differs from what this script expects. Nothing was written for this file.'); problems++; return; }
    text = text.replace(find, () => replace); console.log('[patch] ' + p + ': ' + description);
  }
  if (text === before) return;
  if (!existsSync(backupOf(p))) { mkdirSync(dirname(backupOf(p)), { recursive: true }); copyFileSync(rel(p), backupOf(p)); console.log('[backup] ' + p); }
  writeFileSync(rel(p), crlf ? text.replace(/\n/g, '\r\n') : text, 'utf8');
}

function addFile(p, content) {
  if (existsSync(rel(p))) {
    if (readFileSync(rel(p), 'utf8').replace(/\r\n/g, '\n') === content) { console.log('[ok] ' + p + ': already there'); return; }
    mkdirSync(dirname(backupOf(p)), { recursive: true }); copyFileSync(rel(p), backupOf(p)); console.log('[backup] ' + p + ' (existing file differs, replaced)');
  }
  mkdirSync(dirname(rel(p)), { recursive: true }); writeFileSync(rel(p), content, 'utf8'); console.log('[new] ' + p);
}

if (REVERT) { revert(); process.exit(0); }
if (!existsSync(rel('dashboard/src/store/ui.ts'))) { console.error('Run this from the repository root (the folder that holds "dashboard").'); process.exit(1); }

// Edits first. If one of them cannot be applied, the new files are not written, so the repo is never left half done.
for (const [p, edits] of Object.entries(EDITS)) patchFile(p, edits);
if (problems > 0) { console.error('\nStopped: ' + problems + ' problem(s) above. Files that could not be patched were left untouched. Send me the [FAIL] lines.'); process.exit(1); }
for (const [p, content] of Object.entries(NEW_FILES)) addFile(p, content);
console.log('\nDone. Next, in dashboard/:  npx tsc --noEmit && npx vitest run');
