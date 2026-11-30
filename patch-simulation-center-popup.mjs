// patch-simulation-center-popup.mjs  (run from the repo root: node patch-simulation-center-popup.mjs [--dry] [--undo])
// For every mode (LIVE, SIMULATOR and REPLAY), real alerts and simulated ones alike:
//  1. The "New alerts" pop-up opens in the middle of the screen over a dimmed, blurred page, instead of the bottom-right corner.
//     One row per alert. (The SIM button, if you have it, stays above the blur.)
//  2. Every alert gets its own card (Alerts tab, minimized chips, pop-up row). Alerts of one jacket no longer share one card:
//     a danger and a warning of the same jacket are separate widgets. The same alert repeating on a jacket is still one card with a count.
//  3. Close on a pop-up row only closes the pop-up. The card stays in the Alerts tab and no chip appears (before, Close minimized the card too).
//     Minimize on the card itself still works as before. A new raise or a higher level of the same alert opens its pop-up again.
//  4. Card keys change from n<node> to l<node>-<type> (l#<alert id> once acknowledged), so the existing tests that used card-n1 / chip-n1,
//     the "one card per responder" tests and the e2e latency test are updated, and tests/popup_center_cards_split.test.tsx is added.
// Safe to run twice. --dry shows what would change. --undo restores every edited file from .patch-backups/simulation-center-popup/ and removes the new test.
// Written for the repo as uploaded on 2026-11-30 (with or without the SIM button patch).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd(), DRY = process.argv.includes('--dry'), UNDO = process.argv.includes('--undo');
const BACKUP = '.patch-backups/simulation-center-popup';
const abs = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(abs(p), 'utf8');
const NEW_FILES = ['dashboard/tests/popup_center_cards_split.test.tsx'];
const OLD_TEST = 'dashboard/tests/sim_popup_split.test.tsx'; // from an earlier draft of this patch, if you ran it
function fail(msg) { console.error('PATCH FAILED, nothing written: ' + msg); process.exit(1); }

const EDITS = [
 {
  "file": "dashboard/src/alerts/group.ts",
  "old": "// Turns the ordered tray (rules.ts) into cards (design 3.3): one card per responder with its alerts as lines,",
  "neu": "// Turns the ordered tray (rules.ts) into cards (design 3.3): one card per alert (the same alert type on a responder is one line with a count),"
 },
 {
  "file": "dashboard/src/alerts/group.ts",
  "old": "\nexport function buildCards(t: { cards: TrayItem[]; slim: TrayItem[] }): { cards: Card[]; slim: Card[] } {",
  "neu": "\n// One card per alert (the same type on the same responder, not yet acknowledged, is already one line with a count). Alerts of one responder no longer share a card.\n// The key stays the same while repeats join the line, so a minimized card stays minimized until the signature changes (a new raise or a higher level).\nexport function buildCards(t: { cards: TrayItem[]; slim: TrayItem[] }): { cards: Card[]; slim: Card[] } {"
 },
 {
  "file": "dashboard/src/alerts/group.ts",
  "old": "  const byNode = new Map<number | null, Line[]>(), cards: Card[] = [];",
  "neu": "  const cards: Card[] = [];"
 },
 {
  "file": "dashboard/src/alerts/group.ts",
  "old": "    if (entryFor(l.alert.alert_type)?.class === 'security') cards.push(mk(`u${l.alert.alert_id}`, 'unauth', l.alert.node_id, [l]));\n    else byNode.set(l.alert.node_id, [...(byNode.get(l.alert.node_id) ?? []), l]);",
  "neu": "    const a = l.alert;\n    if (entryFor(a.alert_type)?.class === 'security') cards.push(mk(`u${a.alert_id}`, 'unauth', a.node_id, [l]));\n    else cards.push(mk(a.acknowledged_ts === null ? `l${a.node_id ?? 0}-${a.alert_type}` : `l#${a.alert_id}`, 'responder', a.node_id, [l]));"
 },
 {
  "file": "dashboard/src/alerts/group.ts",
  "old": "  for (const [n, ls] of byNode) cards.push(mk(`n${n ?? 0}`, 'responder', n, ls));",
  "neu": ""
 },
 {
  "file": "dashboard/src/alerts/popup.ts",
  "old": "export function popupItems(cards: Card[], slim: Card[], banners: BannerView[], minimized: Record<string, string>, bannerSeen: Record<string, string>, nodes: Record<number, NodeSnap>): PopupItem[] {",
  "neu": "export function popupItems(cards: Card[], slim: Card[], banners: BannerView[], minimized: Record<string, string>, bannerSeen: Record<string, string>, nodes: Record<number, NodeSnap>, closed: Record<string, string> = {}): PopupItem[] {"
 },
 {
  "file": "dashboard/src/alerts/popup.ts",
  "old": "    if (open.length === 0 || minimized[c.key] === c.sig) continue;",
  "neu": "    if (open.length === 0 || minimized[c.key] === c.sig || closed[c.key] === c.sig) continue;"
 },
 {
  "file": "dashboard/src/store/ui.ts",
  "old": "  bannerSeen: Record<string, string>; // system problem kind -> its text when the pop-up for it was closed; a changed text pops up again\n}",
  "neu": "  bannerSeen: Record<string, string>; // system problem kind -> its text when the pop-up for it was closed; a changed text pops up again\n  popupClosed: Record<string, string>; // card key -> card signature when its pop-up row was closed. The card itself stays in the Alerts tab; a new raise or a higher level pops up again\n}"
 },
 {
  "file": "dashboard/src/store/ui.ts",
  "old": "export const uiStore = createStore<UiState>(() => ({ tab: 'dashboard', selected: null, minimized: {}, dismissed: {}, bannerSeen: {} }));",
  "neu": "export const uiStore = createStore<UiState>(() => ({ tab: 'dashboard', selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {} }));"
 },
 {
  "file": "dashboard/src/store/ui.ts",
  "old": "export const seeBanner = (kind: string, text: string) => uiStore.setState((s) => ({ bannerSeen: { ...s.bannerSeen, [kind]: text } })); // closes the pop-up of a system problem only; the problem stays listed\n",
  "neu": "export const seeBanner = (kind: string, text: string) => uiStore.setState((s) => ({ bannerSeen: { ...s.bannerSeen, [kind]: text } })); // closes the pop-up of a system problem only; the problem stays listed\nexport const closePopup = (key: string, sig: string) => uiStore.setState((s) => ({ popupClosed: { ...s.popupClosed, [key]: sig } })); // closes the pop-up row of an alert card only: the card is not minimized\n"
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "import { minimizeCard, seeBanner, useUi } from '../store/ui.ts';",
  "neu": "import { closePopup, seeBanner, useUi } from '../store/ui.ts';"
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "// Part 1: new alerts pop up at the bottom right, away from the buttons at the top. It does not dim the page and takes no focus, so the commander keeps working.\n// Close on an alert card minimizes it (it waits as a chip at the top). Close on a system problem hides the pop-up only; the problem stays in the Alerts column.",
  "neu": "// New alerts pop up in the middle of the screen over a dimmed, blurred page, one row per alert (z-40: under the SIM button at z-[60]; Settings, Sessions and the red NO LIVE DATA screen are z-50).\n// Close only closes the pop-up row: the alert card stays in the Alerts tab (it is not minimized), and a system problem stays listed in the Alerts column.\n// A new raise or a higher level of the same alert opens its pop-up again."
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "  const dismissed = useUi((s) => s.dismissed), minimized = useUi((s) => s.minimized), bannerSeen = useUi((s) => s.bannerSeen), noData = useWd((s) => s.noData);",
  "neu": "  const dismissed = useUi((s) => s.dismissed), minimized = useUi((s) => s.minimized), bannerSeen = useUi((s) => s.bannerSeen), popupClosed = useUi((s) => s.popupClosed), noData = useWd((s) => s.noData);"
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "    return popupItems(v.cards, v.slim, bannersFor({ recovering, banners, bannerAck }), minimized, bannerSeen, nodes);\n  }, [alerts, acks, dismissed, minimized, bannerSeen, recovering, banners, bannerAck, nodes]);",
  "neu": "    return popupItems(v.cards, v.slim, bannersFor({ recovering, banners, bannerAck }), minimized, bannerSeen, nodes, popupClosed);\n  }, [alerts, acks, dismissed, minimized, bannerSeen, popupClosed, recovering, banners, bannerAck, nodes]);"
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "  const close = (i: PopupItem) => (i.source === 'card' ? minimizeCard(i.key, i.sig) : seeBanner(i.key, i.sig));",
  "neu": "  const close = (i: PopupItem) => (i.source === 'card' ? closePopup(i.key, i.sig) : seeBanner(i.key, i.sig));"
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "    <section aria-label=\"New alerts\" aria-live=\"assertive\" data-testid=\"alert-popup\" className=\"pop fixed bottom-4 right-4 z-40 w-[min(28rem,calc(100vw-2rem))] space-y-3 rounded-3xl border border-line bg-surface p-4 text-fg shadow-2xl shadow-black/50\">",
  "neu": "    <div data-testid=\"alert-popup-backdrop\" className=\"fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/50 p-4 backdrop-blur-md\">\n    <section aria-label=\"New alerts\" aria-live=\"assertive\" data-testid=\"alert-popup\" className=\"pop relative max-h-[calc(100dvh-2rem)] w-[min(32rem,100%)] space-y-3 overflow-y-auto rounded-3xl border border-line bg-surface p-4 text-fg shadow-2xl shadow-black/50\">"
 },
 {
  "file": "dashboard/src/components/AlertPopup.tsx",
  "old": "    </section>\n  );",
  "neu": "    </section>\n    </div>\n  );"
 },
 {
  "file": "e2e/tests/dashboard_latency.spec.ts",
  "old": "  const card = page.getByTestId('card-n1');",
  "neu": "  const card = page.getByTestId('card-l1-man_down');"
 },
 {
  "file": "dashboard/tests/ack_cards.test.tsx",
  "old": "const card = () => screen.getByTestId('card-n1');",
  "neu": "const card = () => document.querySelector('[data-testid^=\"card-l\"]') as HTMLElement; // the one alert card (key l<node>-<type>)"
 },
 {
  "file": "dashboard/tests/alert_card_keyboard.test.tsx",
  "old": "    const btn = within(within(card('n1')).getByRole('heading')).getByRole('button');",
  "neu": "    const btn = within(within(card('l1-man_down')).getByRole('heading')).getByRole('button');"
 },
 {
  "file": "dashboard/tests/alert_card_keyboard.test.tsx",
  "old": "    fireEvent.click(within(within(card('n1')).getByRole('heading')).getByRole('button'));",
  "neu": "    fireEvent.click(within(within(card('l1-man_down')).getByRole('heading')).getByRole('button'));"
 },
 {
  "file": "dashboard/tests/alert_card_keyboard.test.tsx",
  "old": "    expect(card('n1').getAttribute('role')).toBeNull();\n    expect(card('n1').getAttribute('tabindex')).toBeNull();",
  "neu": "    expect(card('l1-man_down').getAttribute('role')).toBeNull();\n    expect(card('l1-man_down').getAttribute('tabindex')).toBeNull();"
 },
 {
  "file": "dashboard/tests/alert_popup.test.tsx",
  "old": "beforeEach(() => { wdStore.setState({ noData: false, sirenOn: false }); uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, tab: 'dashboard' }); });",
  "neu": "beforeEach(() => { wdStore.setState({ noData: false, sirenOn: false }); uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {}, tab: 'dashboard' }); });"
 },
 {
  "file": "dashboard/tests/alert_popup.test.tsx",
  "old": "  it('Close minimizes the card: the pop-up goes, a chip appears and the card leaves the tray', () => {",
  "neu": "  it('Close only closes the pop-up: no chip appears and the card stays in the Alerts tab', () => {"
 },
 {
  "file": "dashboard/tests/alert_popup.test.tsx",
  "old": "    expect(screen.queryByTestId('alert-popup')).toBeNull(); expect(screen.getByTestId('chip-n2')).toBeTruthy(); expect(screen.queryByTestId('card-n2')).toBeNull();",
  "neu": "    expect(screen.queryByTestId('alert-popup')).toBeNull(); expect(screen.queryByTestId('chip-l2-man_down')).toBeNull(); expect(screen.queryByTestId('card-l2-man_down')).not.toBeNull();"
 },
 {
  "file": "dashboard/tests/alert_popup.test.tsx",
  "old": "    expect(v.cards.length).toBe(1);",
  "neu": "    expect(v.cards.length).toBe(2); // one card per alert"
 },
 {
  "file": "dashboard/tests/alerts_tab.test.tsx",
  "old": "    const card = screen.getByTestId('card-n2'); expect(screen.getByTestId('panel-alerts').contains(card)).toBe(true); expect(card.textContent).toContain('DANGER'); expect(card.textContent).toContain('✖');",
  "neu": "    const card = screen.getByTestId('card-l2-man_down'); expect(screen.getByTestId('panel-alerts').contains(card)).toBe(true); expect(card.textContent).toContain('DANGER'); expect(card.textContent).toContain('✖');"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(within(card('n1')).queryByText('FF-01 CO 52 ppm, SCBA OFF')).not.toBeNull();\n    expect(card('n1').textContent).toContain('WARNING');",
  "neu": "    expect(within(card('l1-co_threshold')).queryByText('FF-01 CO 52 ppm, SCBA OFF')).not.toBeNull();\n    expect(card('l1-co_threshold').textContent).toContain('WARNING');"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "  it('a repeat alert joins its card with a count; after Acknowledge a new raise is a new line', () => {",
  "neu": "  it('a repeat alert joins its card with a count; after Acknowledge a new raise is a new card', () => {"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(within(card('n1')).getAllByText('FF-01 CO 52 ppm, SCBA OFF')).toHaveLength(1);\n    expect(within(card('n1')).queryByText('×2')).not.toBeNull();",
  "neu": "    expect(within(card('l1-co_threshold')).getAllByText('FF-01 CO 52 ppm, SCBA OFF')).toHaveLength(1);\n    expect(within(card('l1-co_threshold')).queryByText('×2')).not.toBeNull();"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(within(card('n1')).getAllByText('FF-01 CO 52 ppm, SCBA OFF')).toHaveLength(2);\n    expect(within(card('n1')).queryByText('×2')).toBeNull();",
  "neu": "    expect(within(card('l#5')).getAllByText('FF-01 CO 52 ppm, SCBA OFF')).toHaveLength(1); // the acknowledged one stands alone ...\n    expect(within(card('l1-co_threshold')).getAllByText('FF-01 CO 52 ppm, SCBA OFF')).toHaveLength(1); // ... and the new raise is its own card\n    expect(within(card('l1-co_threshold')).queryByText('×2')).toBeNull();"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(within(card('n1')).queryByText('cleared')).not.toBeNull();",
  "neu": "    expect(within(card('l1-co_threshold')).queryByText('cleared')).not.toBeNull();"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "  it('shows 3 lines and \"+n more\", which opens inside the card', () => {",
  "neu": "  it('gives every alert of one responder its own card, never one shared card', () => {"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(within(card('n1')).getAllByRole('listitem')).toHaveLength(3);\n    fireEvent.click(within(card('n1')).getByRole('button', { name: '+1 more' }));\n    expect(within(card('n1')).getAllByRole('listitem')).toHaveLength(4);",
  "neu": "    for (const k of ['l1-man_down', 'l1-co_threshold', 'l1-heat', 'l1-battery_low']) expect(within(card(k)).getAllByRole('listitem')).toHaveLength(1);\n    expect(screen.getByTestId('tray').querySelectorAll('[data-kind=\"responder\"]')).toHaveLength(4);\n    expect(screen.queryByRole('button', { name: /more/ })).toBeNull();"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    fireEvent.click(within(card('n1')).getByRole('button', { name: 'Minimize' }));\n    expect(screen.queryByTestId('card-n1')).toBeNull();\n    expect(screen.getByTestId('chip-n1').textContent).toBe('FF-01 DANGER ×2 2:04');\n    fireEvent.click(screen.getByTestId('chip-n1'));\n    expect(screen.queryByTestId('card-n1')).not.toBeNull();\n    fireEvent.click(within(card('n1')).getByRole('button', { name: 'Minimize' }));\n    act(() => { liveStore.setState(apply(liveStore.getState(), alertMsg(1, { alert_id: 9, node_id: 1, alert_type: 'heat', level: 'WARNING', episode_id: null }) as unknown as ServerMessage).state); });\n    expect(screen.queryByTestId('card-n1')).not.toBeNull();",
  "neu": "    fireEvent.click(within(card('l1-man_down')).getByRole('button', { name: 'Minimize' }));\n    expect(screen.queryByTestId('card-l1-man_down')).toBeNull();\n    expect(screen.queryByTestId('card-l1-mayday')).not.toBeNull(); // the other alert of the jacket is a card of its own and stays\n    expect(screen.getByTestId('chip-l1-man_down').textContent).toBe('FF-01 DANGER ×1 2:04');\n    fireEvent.click(screen.getByTestId('chip-l1-man_down'));\n    expect(screen.queryByTestId('card-l1-man_down')).not.toBeNull();\n    fireEvent.click(within(card('l1-man_down')).getByRole('button', { name: 'Minimize' }));\n    act(() => { liveStore.setState(apply(liveStore.getState(), alertMsg(1, { alert_id: 9, node_id: 1, alert_type: 'man_down', level: 'DANGER', episode_id: null }) as unknown as ServerMessage).state); });\n    expect(screen.queryByTestId('card-l1-man_down')).not.toBeNull(); // a new raise of the same alert reopens it"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(within(card('n1')).queryByRole('button', { name: 'Dismiss' })).toBeNull();",
  "neu": "    expect(within(card('l1-man_down')).queryByRole('button', { name: 'Dismiss' })).toBeNull();"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(screen.queryByTestId('card-e5')).toBeNull();\n    expect(screen.queryByTestId('card-n1')).not.toBeNull();\n  });",
  "neu": "    expect(screen.queryByTestId('card-e5')).toBeNull();\n    expect(screen.queryByTestId('card-l1-man_down')).not.toBeNull();\n  });"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(card('n1').className).toContain('flash');",
  "neu": "    expect(card('l1-heat').className).toContain('flash');"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    expect(card('n1').className).not.toContain('flash');",
  "neu": "    expect(card('l#1').className).not.toContain('flash'); // acknowledged: the card key is l#<alert id>"
 },
 {
  "file": "dashboard/tests/cards.test.tsx",
  "old": "    fireEvent.click(card('n1'));",
  "neu": "    fireEvent.click(card('l1-man_down'));"
 },
 {
  "file": "dashboard/tests/cards_group.test.ts",
  "old": "  it('makes one card per responder, highest level line first, and orders cards danger first then oldest', () => {",
  "neu": "  it('makes one card per alert, even on the same responder, and orders cards danger first then oldest', () => {"
 },
 {
  "file": "dashboard/tests/cards_group.test.ts",
  "old": "    expect(c.map((x) => [x.key, x.level])).toEqual([['n3', 'DANGER'], ['n1', 'DANGER'], ['n2', 'WARNING']]);\n    expect(c[1].lines.map((l) => l.alert.alert_type)).toEqual(['man_down', 'battery_low']);",
  "neu": "    expect(c.map((x) => [x.key, x.level])).toEqual([['l3-link_lost', 'DANGER'], ['l1-man_down', 'DANGER'], ['l2-heat', 'WARNING'], ['l1-battery_low', 'WARNING']]);\n    for (const x of c) expect(x.lines).toHaveLength(1);\n  });\n  it('keeps the key of a card while repeats join it, and gives an acknowledged alert a key of its own', () => {\n    const k = (al: AlertBody[]) => cards(al).cards.map((x) => x.key);\n    expect(k([mk('heat', 'WARNING'), mk('heat', 'WARNING')])).toEqual(['l1-heat']);\n    expect(k([mk('heat', 'WARNING', { alert_id: 900, acknowledged_ts: 5 }), mk('heat', 'WARNING')])).toEqual(expect.arrayContaining(['l#900', 'l1-heat']));"
 },
 {
  "file": "dashboard/tests/cards_group.test.ts",
  "old": "    expect(sig([a, mk('battery_low', 'WARNING')])).not.toBe(sig([a]));",
  "neu": "    expect(sig([a, { ...a, alert_id: a.alert_id + 50 }])).not.toBe(sig([a])); // a new raise of the same alert"
 },
 {
  "file": "dashboard/tests/cards_group.test.ts",
  "old": "    const c = cards([mk('man_down', 'DANGER', { raised_ts: 1001 }), mk('mayday', 'DANGER', { raised_ts: 1002 })]).cards[0];",
  "neu": "    const c = cards([mk('man_down', 'DANGER', { raised_ts: 1001 }), mk('man_down', 'DANGER', { raised_ts: 1002 })]).cards[0];"
 },
 {
  "file": "dashboard/tests/jacket.test.tsx",
  "old": "    expect(screen.getByTestId('card-n1').className).toContain('flash');\n    await act(async () => { fireEvent.click(within(screen.getByTestId('card-n1')).getByRole('button', { name: 'Acknowledge' })); });",
  "neu": "    expect(screen.getByTestId('card-l1-man_down').className).toContain('flash');\n    await act(async () => { fireEvent.click(within(screen.getByTestId('card-l1-man_down')).getByRole('button', { name: 'Acknowledge' })); });"
 },
 {
  "file": "dashboard/tests/jacket.test.tsx",
  "old": "    expect(screen.getByTestId('card-n1').className).not.toContain('flash');",
  "neu": "    expect((document.querySelector('[data-testid^=\"card-l\"]') as HTMLElement).className).not.toContain('flash'); // an acknowledged alert's card has the key l#<alert id>"
 },
 {
  "file": "dashboard/tests/sim_panel.test.tsx",
  "old": "  uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, tab: 'dashboard' });",
  "neu": "  uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {}, tab: 'dashboard' });"
 }
];
const TEST = "// @vitest-environment jsdom\n// The alert pop-up opens in the middle of the screen over a blurred page (every mode), and every alert has a card of its own.\nimport { describe, it, expect, beforeEach, afterEach } from 'vitest';\nimport { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';\nimport AlertPopup from '../src/components/AlertPopup.tsx';\nimport LiveScreen from '../src/components/LiveScreen.tsx';\nimport { liveStore } from '../src/store/live.ts';\nimport { uiStore } from '../src/store/ui.ts';\nimport { apply, initialState } from '../src/store/reducer.ts';\nimport type { ServerMessage } from '../src/gen/ws.ts';\nimport { snapshot } from './helpers.ts';\n\nconst row = (id: number, type: string, level: string, nodeId = 1) => ({\n  alert_id: id, node_id: nodeId, alert_type: type, level, reasons: null, authenticated: 1, episode_id: null, raised_ts: 1000 + id,\n  cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: null, last_seen_ts: null,\n});\nconst load = (alerts: unknown[], mode = 'LIVE') => act(() => {\n  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ session: { session_id: 4, started_ts: 1, mode, session_label: null }, srv_ts: 2000, open_alerts: alerts }) as unknown as ServerMessage).state);\n});\nconst THREE = [row(1, 'man_down', 'DANGER'), row(2, 'scba_expired', 'DANGER'), row(3, 'signal_lost', 'WARNING')];\n\nbeforeEach(() => uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {} }));\nafterEach(cleanup);\n\ndescribe('pop-up in the middle, page blurred', () => {\n  for (const mode of ['LIVE', 'SIMULATOR', 'REPLAY']) {\n    it('is centred over a blurred, dimmed backdrop in ' + mode + ' mode, with one row per alert', () => {\n      load(THREE, mode); render(<AlertPopup />);\n      const back = screen.getByTestId('alert-popup-backdrop'), pop = screen.getByTestId('alert-popup');\n      for (const c of ['fixed', 'inset-0', 'place-items-center', 'backdrop-blur-md', 'bg-black/50']) expect(back.className).toContain(c);\n      expect(back.contains(pop)).toBe(true);\n      expect(pop.className).not.toContain('bottom-4');\n      expect(pop.className).not.toContain('right-4');\n      expect(within(pop).getAllByRole('listitem')).toHaveLength(3);\n    });\n  }\n  it('Close removes the pop-up together with the blur', () => {\n    load([row(1, 'man_down', 'DANGER')]); render(<AlertPopup />);\n    fireEvent.click(screen.getByRole('button', { name: /Close alert/ }));\n    expect(screen.queryByTestId('alert-popup')).toBeNull();\n    expect(screen.queryByTestId('alert-popup-backdrop')).toBeNull();\n  });\n  it('Close on one row closes only that row: the card stays in the Alerts tab and no chip appears', () => {\n    load(THREE); render(<><LiveScreen /><AlertPopup /></>);\n    fireEvent.click(screen.getAllByRole('button', { name: /Close alert/ })[0]);\n    expect(within(screen.getByTestId('alert-popup')).getAllByRole('listitem')).toHaveLength(2);\n    expect(screen.getByTestId('card-l1-man_down')).toBeTruthy();\n    expect(screen.getByTestId('card-l1-scba_expired')).toBeTruthy();\n    expect(screen.queryByTestId('chip-l1-man_down')).toBeNull();\n    expect(screen.queryByTestId('chip-l1-scba_expired')).toBeNull();\n    expect(uiStore.getState().minimized).toEqual({});\n  });\n  it('Close all closes every row and still leaves every card where it is', () => {\n    load(THREE); render(<><LiveScreen /><AlertPopup /></>);\n    fireEvent.click(screen.getByTestId('popup-close-all'));\n    expect(screen.queryByTestId('alert-popup-backdrop')).toBeNull();\n    expect(screen.getByTestId('tray').querySelectorAll('[data-kind=\"responder\"]')).toHaveLength(3);\n    expect(uiStore.getState().minimized).toEqual({});\n  });\n  it('a closed row opens again on a new raise of the same alert', () => {\n    load([row(1, 'man_down', 'DANGER')]); render(<AlertPopup />);\n    fireEvent.click(screen.getByRole('button', { name: /Close alert/ })); expect(screen.queryByTestId('alert-popup')).toBeNull();\n    load([row(1, 'man_down', 'DANGER'), row(9, 'man_down', 'DANGER')]);\n    expect(screen.getByTestId('alert-popup')).toBeTruthy();\n  });\n  it('nothing is drawn, no blur either, when there is no alert', () => {\n    load([]); render(<AlertPopup />);\n    expect(screen.queryByTestId('alert-popup-backdrop')).toBeNull();\n  });\n});\n\ndescribe('one card per alert', () => {\n  it('three alerts of one jacket are three cards in the Alerts tab, each with one line', () => {\n    load(THREE); render(<LiveScreen />);\n    const tray = screen.getByTestId('tray');\n    expect(tray.querySelectorAll('[data-kind=\"responder\"]')).toHaveLength(3);\n    for (const k of ['l1-man_down', 'l1-scba_expired', 'l1-signal_lost']) expect(within(screen.getByTestId('card-' + k)).getAllByRole('listitem')).toHaveLength(1);\n  });\n  it('a danger card and a warning card of the same jacket are separate widgets', () => {\n    load([row(1, 'man_down', 'DANGER'), row(2, 'heat', 'WARNING'), row(3, 'battery_low', 'WARNING')]); render(<LiveScreen />);\n    expect(screen.getByTestId('card-l1-man_down').textContent).not.toContain('HEAT');\n    expect(screen.getByTestId('card-l1-heat').textContent).not.toContain('BATTERY');\n  });\n});\n";
const EDITED = [...new Set(EDITS.map((e) => e.file))];

if (UNDO) {
  for (const p of EDITED) {
    const b = path.join(BACKUP, p);
    if (!fs.existsSync(abs(b))) { console.log('[skip] no backup for ' + p); continue; }
    if (!DRY) fs.copyFileSync(abs(b), abs(p));
    console.log('[restore] ' + p);
  }
  for (const p of NEW_FILES) if (fs.existsSync(abs(p))) { if (!DRY) fs.rmSync(abs(p)); console.log('[remove] ' + p); }
  console.log(DRY ? 'DRY RUN: nothing changed' : 'Undone.');
  process.exit(0);
}

for (const p of EDITED) if (!fs.existsSync(abs(p))) fail('missing ' + p);
if (read('dashboard/src/alerts/group.ts').includes('simulated alert: its own card')) fail('an earlier draft of this patch is applied (SIMULATOR-only version). Run that script with --undo first, then run this one.');

const state = new Map(), log = [];
for (const e of EDITS) {
  const cur = state.has(e.file) ? state.get(e.file) : read(e.file);
  if (cur.includes(e.neu) && (!cur.includes(e.old) || e.neu.includes(e.old))) continue; // already applied
  const n = cur.split(e.old).length - 1;
  if (n === 0) {
    fail('anchor not found in ' + e.file + ': ' + e.old.slice(0, 80).replace(/\n/g, ' / ') + '. The file differs from the one this patch was written for.');
  }
  if (n !== 1) fail('anchor found ' + n + ' times (expected 1) in ' + e.file + ': ' + e.old.slice(0, 80).replace(/\n/g, ' / '));
  state.set(e.file, cur.replace(e.old, () => e.neu));
}
for (const p of EDITED) log.push((state.has(p) ? '[patch] ' : '[skip]  ') + p + (state.has(p) ? '' : ' (already applied)'));
if (fs.existsSync(abs(OLD_TEST))) { log.push('[remove] ' + OLD_TEST + ' (earlier draft)'); if (!DRY) fs.rmSync(abs(OLD_TEST)); }
for (const p of NEW_FILES) {
  if (fs.existsSync(abs(p)) && read(p) === TEST) log.push('[skip]  ' + p + ' (already there)');
  else { state.set(p, TEST); log.push('[write] ' + p); }
}
if (!DRY) {
  for (const p of EDITED) {
    const b = path.join(BACKUP, p);
    if (state.has(p) && !fs.existsSync(abs(b))) { fs.mkdirSync(path.dirname(abs(b)), { recursive: true }); fs.copyFileSync(abs(p), abs(b)); }
  }
  for (const [p, c] of state) { fs.mkdirSync(path.dirname(abs(p)), { recursive: true }); fs.writeFileSync(abs(p), c); }
}
console.log(log.join('\n'));
console.log(DRY ? '\nDRY RUN: nothing written' : '\nDone. Next:\n  1. cd dashboard && npm run typecheck && npm test\n  2. npm run build   (the host serves dashboard/dist), then Ctrl+Shift+R in the browser\n  3. Raise an alert: the pop-up opens in the middle over a blurred page, and each alert has its own card.');
