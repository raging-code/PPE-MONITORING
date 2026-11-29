// patch-monitoring-state.mjs
// Fixes two things on the live dashboard:
//  1. After a reload (or on a second screen) the bar kept saying "Browser siren off: click Start monitoring", with the Start monitoring button and the jacket check,
//     although the host was already monitoring. It now follows the host: one "SIREN OFF: click to enable" button, nothing else.
//  2. End shift is disabled while the host is not monitoring. A Start monitoring accepted on this screen is copied into the live state at once (no reload needed).
// Also updates the tests that assumed the old behaviour, adds tests/monitoring_state_ui.test.tsx and docs/adr/0084.md.
//
// Usage: drop this file in the repo root (the folder that contains dashboard/) and run:   node patch-monitoring-state.mjs --check    then    node patch-monitoring-state.mjs
// Safe to run twice. Nothing is written unless every edit matches. CRLF files keep CRLF. Backups: .patch-backups/monitoring-state/
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const ROOT = ['.', 'PPE-MONITORING-main'].find((r) => fs.existsSync(path.join(r, 'dashboard', 'src', 'components', 'AudioBar.tsx')));
if (!ROOT) { console.error('✖ Cannot find dashboard/src/components/AudioBar.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const EDITS = {
 "dashboard/src/audio/gate.ts": [
  {
   "find": "export interface GateState { started: boolean;",
   "replace": "export interface GateState { started: boolean; hostOn: boolean;"
  },
  {
   "find": "createStore<GateState>(() => ({ started: false,",
   "replace": "createStore<GateState>(() => ({ started: false, hostOn: false,"
  },
  {
   "find": "set({ msg: startMsg(r) });",
   "replace": "set({ msg: startMsg(r), ...(r.kind === 'ok' ? { hostOn: true } : {}) });"
  }
 ],
 "dashboard/src/components/Shell.tsx": [
  {
   "find": "import { useLive } from '../store/live.ts';",
   "replace": "import { liveStore, useLive } from '../store/live.ts';"
  },
  {
   "find": "  const onLogin = async (token: string) => {",
   "replace": "  // The host sends monitoring_active only in the snapshot, so a Start monitoring that this screen just made is copied into the live state here: End shift and the sound bar then agree with the host at once.\n  useEffect(() => gate?.store.subscribe((s, prev) => { if (s.hostOn && !prev.hostOn) liveStore.setState({ monitoringActive: true }); }), [gate]);\n\n  const onLogin = async (token: string) => {"
  }
 ],
 "dashboard/src/components/AudioBar.tsx": [
  {
   "find": "import { sirenView, type Gate } from '../audio/gate.ts';",
   "replace": "import { sirenView, type Gate } from '../audio/gate.ts';\nimport { useLive } from '../store/live.ts';"
  },
  {
   "find": "const g = useStore(gate.store), view = sirenView(g);",
   "replace": "const g = useStore(gate.store), view = sirenView(g), monitoring = useLive((s) => s.monitoringActive); // monitoring: the host is already monitoring (this page was reloaded, or opened on a second screen)"
  },
  {
   "find": "      {view === 'locked' && (\n",
   "replace": "      {view === 'locked' && monitoring && <button type=\"button\" className={btn} onClick={() => void gate.startMonitoring()}>SIREN OFF: click to enable</button>}\n      {view === 'locked' && !monitoring && (\n"
  },
  {
   "find": "{view === 'locked' && before}",
   "replace": "{view === 'locked' && !monitoring && before}"
  }
 ],
 "dashboard/src/components/TopStrip.tsx": [
  {
   "find": "const session = useLive((s) => s.session), alerts =",
   "replace": "const session = useLive((s) => s.session), monitoring = useLive((s) => s.monitoringActive), alerts ="
  },
  {
   "find": "className={PRIMARY} onClick={() => setEnding(true)}>End shift</button>",
   "replace": "className={PRIMARY} disabled={!monitoring} title={monitoring ? undefined : 'Start monitoring first'} onClick={() => setEnding(true)}>End shift</button>"
  }
 ],
 "dashboard/tests/gate_ui.test.tsx": [
  {
   "find": "const live = () => liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);",
   "replace": "const live = () => liveStore.setState(apply(initialState('CONNECTING'), snapshot({ monitoring_active: false }) as unknown as ServerMessage).state); // a host that is not monitoring yet"
  }
 ],
 "dashboard/tests/mute_ui.test.tsx": [
  {
   "find": "liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);",
   "replace": "liveStore.setState(apply(initialState('CONNECTING'), snapshot({ monitoring_active: false }) as unknown as ServerMessage).state); // a host that is not monitoring yet"
  }
 ],
 "dashboard/tests/wearer_confirm_ui.test.tsx": [
  {
   "find": "const live = () => liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);",
   "replace": "const live = () => liveStore.setState(apply(initialState('CONNECTING'), snapshot({ monitoring_active: false }) as unknown as ServerMessage).state); // a host that is not monitoring yet"
  },
  {
   "find": "{ ...snapshot(), roster:",
   "replace": "{ ...snapshot({ monitoring_active: false }), roster:"
  }
 ],
 "dashboard/tests/shift_ui.test.tsx": [
  {
   "find": "  it('is never blocked: the button works with nothing open, before Start monitoring and while the host recovers', () => {\n    live({ monitoring_active: false, recovering: true }); render(<TopStrip fetchFn={host({}).fetchFn} />);\n    fireEvent.click(screen.getByRole('button', { name: 'End shift' }));\n    expect(screen.getByRole('dialog').textContent).toContain('Nothing is open right now.');\n  });",
   "replace": "  it('is off until the host is monitoring (ADR 0084), and from then on never blocked: it works with nothing open and while the host recovers', () => {\n    live({ monitoring_active: false, recovering: true }); render(<TopStrip fetchFn={host({}).fetchFn} />);\n    const end = screen.getByRole('button', { name: 'End shift' }) as HTMLButtonElement;\n    expect(end.disabled).toBe(true); fireEvent.click(end); expect(screen.queryByRole('dialog')).toBeNull();\n    cleanup(); live({ monitoring_active: true, recovering: true }); render(<TopStrip fetchFn={host({}).fetchFn} />);\n    expect((screen.getByRole('button', { name: 'End shift' }) as HTMLButtonElement).disabled).toBe(false);\n    fireEvent.click(screen.getByRole('button', { name: 'End shift' }));\n    expect(screen.getByRole('dialog').textContent).toContain('Nothing is open right now.');\n  });"
  }
 ]
};
const NEW_FILES = {
 "dashboard/tests/monitoring_state_ui.test.tsx": "// @vitest-environment jsdom\n// Requirements: REQ-AUD-001, REQ-SES-001\n// ADR 0084: the sound bar and End shift follow the host's monitoring_active, not only this tab's memory.\nimport { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';\nimport { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';\nimport Shell from '../src/components/Shell.tsx';\nimport { liveStore } from '../src/store/live.ts';\nimport { apply, initialState } from '../src/store/reducer.ts';\nimport { wdStore } from '../src/store/watchdog.ts';\nimport { audioStore } from '../src/audio/siren.ts';\nimport { createGate, gateStore } from '../src/audio/gate.ts';\nimport type { ServerMessage } from '../src/gen/ws.ts';\nimport { snapshot } from './helpers.ts';\n\nconst mkGate = (status = 200) => {\n  const ctx = { state: 'suspended', sampleRate: 8000, destination: 'd', resume: vi.fn(async function (this: { state: string }) { ctx.state = 'running'; }),\n    createBuffer: (_c: number, n: number) => { const a = new Float32Array(n); return { getChannelData: () => a }; },\n    createBufferSource: () => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }) };\n  const f = vi.fn(async () => ({ status, json: async () => ({ monitoring_active: true }) }) as unknown as Response);\n  return { gate: createGate({ api: { fetchFn: f as unknown as typeof fetch, getToken: () => 't' }, makeCtx: () => ctx }), f };\n};\nconst deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });\nconst live = (monitoring: boolean) => liveStore.setState(apply(initialState('CONNECTING'), snapshot({ monitoring_active: monitoring }) as unknown as ServerMessage).state);\nconst endShift = () => screen.getByRole('button', { name: 'End shift' }) as HTMLButtonElement;\nbeforeEach(() => { window.sessionStorage.clear(); wdStore.setState({ noData: false, sirenOn: false }); audioStore.setState({ unlocked: false, ctx: null }); gateStore.setState(gateStore.getInitialState()); });\nafterEach(cleanup);\n\ndescribe('the sound bar when the host is already monitoring (page reloaded or a second screen)', () => {\n  it('does not say \"click Start monitoring\" and does not ask for the jackets again: one SIREN OFF button turns the sound on', async () => {\n    live(true); const { gate, f } = mkGate(); render(<Shell {...deps()} gate={gate} />);\n    expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull();\n    expect(screen.queryByRole('button', { name: 'Start monitoring' })).toBeNull();\n    expect(screen.queryByText('Confirm who wears the jackets first.')).toBeNull(); expect(screen.queryByText(/Jackets confirmed/)).toBeNull();\n    const on = screen.getByRole('button', { name: 'SIREN OFF: click to enable' }) as HTMLButtonElement; expect(on.disabled).toBe(false);\n    await act(async () => { fireEvent.click(on); });\n    await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull());\n    expect(f.mock.calls.filter((c) => (c as unknown[])[0] === '/api/session/start')).toHaveLength(1); // repeating it is safe on the host\n    expect(screen.queryByRole('button', { name: 'SIREN OFF: click to enable' })).toBeNull();\n  });\n  it('a host that is not monitoring yet still shows the Start monitoring step', () => {\n    live(false); const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);\n    expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull();\n    expect(screen.getByRole('button', { name: 'Start monitoring' })).not.toBeNull();\n  });\n});\n\ndescribe('End shift follows the host', () => {\n  it('is disabled before monitoring and enabled once Start monitoring is accepted, with no reload', async () => {\n    live(false); const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);\n    expect(endShift().disabled).toBe(true); expect(endShift().title).toBe('Start monitoring first');\n    fireEvent.click(endShift()); expect(screen.queryByRole('dialog')).toBeNull();\n    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });\n    await waitFor(() => expect(endShift().disabled).toBe(false));\n    expect(liveStore.getState().monitoringActive).toBe(true);\n  });\n  it('stays disabled when the host refuses Start monitoring', async () => {\n    live(false); const { gate } = mkGate(503); render(<Shell {...deps()} gate={gate} />);\n    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });\n    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeNull());\n    expect(endShift().disabled).toBe(true); expect(liveStore.getState().monitoringActive).toBe(false);\n  });\n  it('is enabled at once when the host was already monitoring', () => {\n    live(true); const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);\n    expect(endShift().disabled).toBe(false);\n  });\n});\n",
 "docs/adr/0084.md": "# ADR 0084: the sound bar and End shift follow the host's monitoring state\n\nStatus: Accepted (operator request, 2026-11-29).\n\nDesign: Rev 3.45 stays frozen. This amends ADR 0022 (End shift \"is never blocked ... before Start monitoring\") and ADR 0083 (the one-click Start monitoring). Dashboard only: no endpoint, migration, wire message or settings key.\n\n## 1. Problem\n\n- After a reload (or a second screen) the page showed \"Browser siren off: click Start monitoring\", the Start monitoring button and the jacket confirmation again, although the host was already monitoring. The page remembered \"started\" only in memory, and a reload forgets it.\n- The host sends `monitoring_active` only in the snapshot, so a Start monitoring made on this screen never reached the live state until the next reload or resync.\n- End shift was always enabled, even when there was no monitoring to end.\n\n## 2. Decision\n\n- **The host decides.** The sound bar and End shift read `monitoringActive` from the live state, which is the host's `monitoring_active`.\n- **Host already monitoring, this page not started (reload, second screen):** the bar shows no \"click Start monitoring\" line, no Start monitoring button, no jacket check and no \"Confirm who wears the jackets first.\" It shows one button, \"SIREN OFF: click to enable\". A browser never plays sound before a click, so one click is unavoidable; it calls the same `startMonitoring()` (siren unlock, Web Lock, wake lock, start beep, then the idempotent `POST /api/session/start`). It is never held back by the jacket check: turning the siren on must not wait for paperwork.\n- **Host not monitoring yet:** unchanged (ADR 0083): the siren-off line, Start monitoring, the jacket check.\n- **Start monitoring accepted on this screen:** `gate.hostOn` is set when the host answers 200, and `Shell` copies it into `monitoringActive`, so End shift and the bar agree with the host at once, with no reload. A refused start sets nothing.\n- **End shift is disabled while the host is not monitoring** (title: \"Start monitoring first\"). From the moment it is monitoring it is again never blocked: it works with nothing open and while the host recovers.\n- **End shift does not stop monitoring.** The host opens the next session with `monitoring_active` carried (ADR 0029, sessions.py), and frames, alerts and sound continue, so the bar stays on \"Siren ON\" after End shift. That is unchanged.\n\n## 3. Tests\n\n`tests/monitoring_state_ui.test.tsx` (reload shows one SIREN OFF button and no jacket check; a fresh host still shows Start monitoring; End shift off before monitoring, on after an accepted start without a reload, off after a refused start, on when the host was already monitoring). `gate_ui`, `mute_ui` and `wearer_confirm_ui` now start from a host that is not monitoring yet, and the End shift test in `shift_ui` states the new rule.\n"
};

const BACKUP = path.join(ROOT, '.patch-backups', 'monitoring-state');
const plan = []; let bad = 0;
for (const [file, edits] of Object.entries(EDITS)) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) { console.error(`✖ ${file}: not found`); bad++; continue; }
  const raw = fs.readFileSync(full, 'utf8'), crlf = raw.includes('\r\n');
  let text = raw.replace(/\r\n/g, '\n'), changed = false, ok = true;
  for (const [i, e] of edits.entries()) {
    if (text.includes(e.replace)) continue; // already applied
    const n = text.split(e.find).length - 1;
    if (n !== 1) { console.error(`✖ ${file}: edit ${i + 1} found ${n} times (expected 1). Your copy differs from the one this patch was made for.`); ok = false; bad++; break; }
    text = text.replace(e.find, () => e.replace); changed = true;
  }
  if (!ok) continue;
  plan.push({ file, full, raw, out: crlf ? text.replace(/\n/g, '\r\n') : text, changed });
}
for (const [file, content] of Object.entries(NEW_FILES)) {
  const full = path.join(ROOT, file);
  plan.push({ file, full, raw: null, out: content, changed: !fs.existsSync(full), isNew: true });
}
if (bad) { console.error(`\nNothing was written: ${bad} problem(s) above. Send me the file named above.`); process.exit(1); }
let count = 0;
for (const p of plan) {
  if (!p.changed) { console.log(`= ${p.file}: already ${p.isNew ? 'there' : 'patched'}`); continue; }
  console.log(`✓ ${p.file}: will ${p.isNew ? 'be created' : 'change'}`); count++;
}
if (CHECK) { console.log(`\n--check: ${count} file(s) would change. Nothing was written.`); process.exit(0); }
if (!count) { console.log('\nNothing to do: everything is already patched.'); process.exit(0); }
for (const p of plan) {
  if (!p.changed) continue;
  if (p.raw !== null) { const b = path.join(BACKUP, p.file); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.writeFileSync(b, p.raw); }
  fs.mkdirSync(path.dirname(p.full), { recursive: true }); fs.writeFileSync(p.full, p.out);
}
console.log(`\n✓ ${count} file(s) written. Backups: .patch-backups/monitoring-state`);
console.log('Next: cd dashboard && npx tsc --noEmit && npx vitest run && npm run build   (then hard-refresh the browser: Ctrl+Shift+R)');
