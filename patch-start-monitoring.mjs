// patch-start-monitoring.mjs
// Two fixes in one script.
//
//  1. Jacket confirmation survives a page reload.
//     dashboard/src/store/wearers.ts: the "I confirmed who wears the jackets" flag (confirmedSig) is also kept in sessionStorage.
//     It still lapses when anyone changes who wears what (the string no longer matches), Log out clears it (resetWearers), and a new
//     browser session (next shift) starts without it. If storage is missing or refuses, it stays in memory only, as before.
//     New test: dashboard/tests/wearer_confirm_persist.test.ts
//
//  2. No more "Test sound" step. Start monitoring is one click once the jackets are confirmed.
//     dashboard/src/audio/gate.ts: testSound() and the `tested` flag are removed; startMonitoring() creates the audio engine inside the click
//     (the click is the user gesture the browser needs), and plays the same short 880 Hz beep once as it starts, so the operator hears that the
//     speakers work. No beep while muted, none on a repeat click, none in a tab that does not own the siren. A browser with no audio engine
//     shows "SIREN OFF: click to enable" instead of failing, and that click tries again.
//     dashboard/src/components/AudioBar.tsx: the Test sound button and "Play the test sound first." are gone; Start monitoring is disabled
//     only while the jacket check is open ("Confirm who wears the jackets first.").
//     Start monitoring stays its own button (the Confirm click does not start it).
//     Tests updated: gate.test.ts, gate_ui.test.tsx, mute_ui.test.tsx, wearer_confirm_ui.test.tsx, and e2e/tests/start_monitoring.spec.ts.
//     Comments in Shell.tsx and runtime.ts updated. New ADR: docs/adr/0083.md (amends ADR 0020 and 0080).
//
// Usage: put this file in the repo root (PPE-MONITORING-main/, next to dashboard/) and run
//     node patch-start-monitoring.mjs --check     (report only, writes nothing)
//     node patch-start-monitoring.mjs             (apply)
// Safe to run twice. Nothing is written unless every file matches what the patch expects. CRLF is kept.
// Backups of every changed file go to .patch-backups/start-monitoring/ (one folder, delete it when you are happy).
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const root = ['.', '..'].find((r) => fs.existsSync(path.join(r, 'dashboard', 'src', 'audio', 'gate.ts')));
if (root === undefined) { console.error('✖ Cannot find dashboard/src/audio/gate.ts. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const P = (...a) => path.join(root, ...a);

class Miss extends Error {}
// Replace `a` by `b`; `a` must occur exactly once.
const rep = (s, a, b, what) => {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Miss(`${what ?? a.slice(0, 70)}: expected 1 match, found ${n}`);
  return s.replace(a, () => b);
};
// Replace everything from the start of `from` up to (not including) `to`.
const between = (s, from, to, b, what) => {
  const i = s.indexOf(from), j = s.indexOf(to, i + 1);
  if (i < 0 || j < 0) throw new Miss(`${what ?? from.slice(0, 70)}: start or end marker not found`);
  return s.slice(0, i) + b + s.slice(j);
};
// Replace every occurrence; at least `min` must exist.
const repAll = (s, a, b, min, what) => {
  const n = s.split(a).length - 1;
  if (n < min) throw new Miss(`${what ?? a.slice(0, 70)}: expected at least ${min} matches, found ${n}`);
  return s.split(a).join(b);
};

/* ------------------------------------------------------------------ 1. wearers.ts */
const wearers = (s) => {
  s = rep(s, `const START: WearerState = { byNode: {}, people: null, confirmedSig: null };
export const wearerStore = createStore<WearerState>(() => START);`,
`const START: WearerState = { byNode: {}, people: null, confirmedSig: null };
// The confirmation is kept in sessionStorage so a reload does not ask again. It is the same string as confirmedSig, so a later change of who wears what still makes it lapse,
// and a new browser session (the next shift) starts without it. Storage can be missing or refuse: then the confirmation lives in memory only, as before.
export const CONFIRM_KEY = 'ppe-wearers-confirmed';
const saved = (): string | null => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(CONFIRM_KEY); } catch { return null; } };
const keep = (sig: string | null): void => { try { if (typeof sessionStorage === 'undefined') return; if (sig === null) sessionStorage.removeItem(CONFIRM_KEY); else sessionStorage.setItem(CONFIRM_KEY, sig); } catch { /* memory only */ } };
export const wearerStore = createStore<WearerState>(() => ({ ...START, confirmedSig: saved() }));`, 'wearers: store');
  s = rep(s, `export const confirmWearers = () => wearerStore.setState((s) => ({ confirmedSig: s.people === null ? null : sigOf(s.people) }));
export const resetWearers = () => wearerStore.setState(START);`,
`export const confirmWearers = () => wearerStore.setState((s) => { const sig = s.people === null ? null : sigOf(s.people); keep(sig); return { confirmedSig: sig }; });
export const resetWearers = () => { keep(null); wearerStore.setState(START); };`, 'wearers: confirm/reset');
  return s;
};

/* ------------------------------------------------------------------ 2. gate.ts */
const gate = (s) => {
  s = rep(s, `// Test sound and Start monitoring gate (design 3.7, 3.9, 3.12). Browser audio needs a user gesture, so the page offers Test sound first
// and Start monitoring only after the test tone played. Start monitoring unlocks the siren,`,
`// Start monitoring gate (design 3.7, 3.9, 3.12; ADR 0083). Browser audio needs a user gesture, so the audio engine is created inside the Start monitoring click
// (there is no separate Test sound step any more) and one short beep plays as it starts. Start monitoring unlocks the siren,`, 'gate: header');
  s = rep(s, `export interface GateState { tested: boolean; started: boolean;`, `export interface GateState { started: boolean;`, 'gate: GateState');
  s = rep(s, `createStore<GateState>(() => ({ tested: false, started: false,`, `createStore<GateState>(() => ({ started: false,`, 'gate: initial state');
  // helpers, placed before the visibility hook
  s = rep(s, `  p.visibility?.onChange(() => {`,
`  // The audio engine is made inside a click (Start monitoring or SIREN OFF), before the first await, so the browser counts it as a user gesture.
  // A browser with no audio engine leaves ctx empty: the bar then shows SIREN OFF and the next click tries again.
  const ensureCtx = () => { if (!ctx) { try { ctx = p.makeCtx(); } catch { /* no audio here: SIREN OFF shows */ } } };
  // The start beep: the old test tone, played once so the operator hears that the speakers and the volume work. A courtesy only: it never blocks the start.
  const beep = () => {
    try {
      if (!ctx) return;
      const rate = ctx.sampleRate, n = Math.round(rate * TEST_TONE_S), buf = ctx.createBuffer(1, n, rate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin((2 * Math.PI * TEST_TONE_HZ * i) / rate);
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = false; src.connect(ctx.destination); src.start();
    } catch { /* silent */ }
  };
  p.visibility?.onChange(() => {`, 'gate: helpers');
  s = between(s, `    async testSound(): Promise<void> {`, `    // The SIREN OFF click:`,
`    // Start monitoring is one click: no Test sound first (ADR 0083). Unlock first, tell the host second: the browser siren is for the day the host is dead, so it must not wait for the host.
    // The beep plays once, when this tab first takes the siren, and not while muted.
    async startMonitoring(): Promise<'busy' | ActionResult<unknown>['kind']> {
      if (starting) return 'busy';
      starting = true;
      try {
        set({ started: true, msg: null });
        ensureCtx();
        try { await ctx?.resume?.(); } catch { /* sync() shows SIREN OFF */ }
        const had = store.getState().owner === 'me';
        if (!had) set({ owner: await takeLock() });
        sync();
        if (!had && store.getState().owner === 'me' && !store.getState().muted) beep();
        void acquireWake();
        const r = await postSessionStart(p.api);
        set({ msg: startMsg(r) });
        return r.kind;
      } finally { starting = false; }
    },
`, 'gate: testSound + startMonitoring');
  s = rep(s, `      try { await ctx?.resume?.(); } catch { /* still off */ }`, `      ensureCtx();\n      try { await ctx?.resume?.(); } catch { /* still off */ }`, 'gate: enable');
  return s;
};

/* ------------------------------------------------------------------ 3. AudioBar.tsx */
const audioBar = (s) => {
  s = rep(s, `Test sound and Start monitoring, Siren ON`, `Start monitoring, Siren ON`, 'AudioBar: comment');
  s = rep(s, `          <button type="button" className={ghost} onClick={() => void gate.testSound()}>Test sound</button>\n`, '', 'AudioBar: Test sound button');
  s = rep(s, `disabled={!g.tested || !!startBlocked}`, `disabled={!!startBlocked}`, 'AudioBar: disabled');
  s = rep(s, `          {!g.tested && <p className="text-muted">Play the test sound first.</p>}\n`, '', 'AudioBar: hint');
  return s;
};

/* ------------------------------------------------------------------ 4. comments */
const shell = (s) => rep(s, `// Test sound and Start monitoring (P22c-2)`, `// Start monitoring (P22c-2, ADR 0083)`, 'Shell: comment');
const runtime = (s) => rep(s, `Start monitoring gate (3.7): Test sound, wake lock,`, `Start monitoring gate (3.7): start beep, wake lock,`, 'runtime: comment');

/* ------------------------------------------------------------------ 5. tests */
const gateTest = (s) => {
  s = rep(s, `function tab(o: { locks?: FakeLocks; wake?: FakeWake; status?: number } = {}) {`, `function tab(o: { locks?: FakeLocks; wake?: FakeWake; status?: number; makeCtx?: () => GateCtx } = {}) {`, 'gate.test: tab signature');
  s = rep(s, `makeCtx: () => ctx, locks:`, `makeCtx: o.makeCtx ?? (() => ctx), locks:`, 'gate.test: tab makeCtx');
  s = between(s, `describe('Test sound before Start monitoring (3.9, 3.12)'`, `describe('SIREN OFF`,
`describe('Start monitoring is one click, no Test sound (3.9, 3.12; ADR 0083)', () => {
  it('unlocks audio, plays one short start beep, then POSTs /api/session/start with the token', async () => {
    const t = tab();
    expect(t.ctx.sources).toHaveLength(0); expect(t.audio.getState().unlocked).toBe(false); // nothing plays before the click
    expect(await t.gate.startMonitoring()).toBe('ok');
    expect(t.audio.getState()).toMatchObject({ unlocked: true }); expect(sirenView(t.store.getState())).toBe('on');
    expect(t.ctx.sources).toHaveLength(1); expect(t.ctx.sources[0].start).toHaveBeenCalledTimes(1);
    const [url, init] = t.f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/session/start'); expect(init.method).toBe('POST'); expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });
  it('plays no beep while muted, and the siren starts muted', async () => {
    const t = tab(); t.gate.mute();
    expect(await t.gate.startMonitoring()).toBe('ok');
    expect(t.ctx.sources).toHaveLength(0); expect(t.audio.getState().unlocked).toBe(false); expect(sirenView(t.store.getState())).toBe('muted');
  });
  it('a browser that blocks audio shows SIREN OFF; one click on it brings the siren on', async () => {
    const t = tab(); t.ctx.resume.mockRejectedValueOnce(new Error('blocked'));
    expect(await t.gate.startMonitoring()).toBe('ok');
    expect(sirenView(t.store.getState())).toBe('off'); expect(t.audio.getState().unlocked).toBe(false);
    await t.gate.enable();
    expect(sirenView(t.store.getState())).toBe('on'); expect(t.audio.getState().unlocked).toBe(true);
  });
  it('a browser with no audio engine shows SIREN OFF instead of failing, and the host is still told', async () => {
    const t = tab({ makeCtx: () => { throw new Error('no audio'); } });
    expect(await t.gate.startMonitoring()).toBe('ok');
    expect(sirenView(t.store.getState())).toBe('off'); expect(t.audio.getState().unlocked).toBe(false); expect(t.f).toHaveBeenCalledTimes(1);
  });
  it('audio is unlocked even when the host does not answer: the siren is for a dead host; a second click does not beep again', async () => {
    const t = tab({ status: 503 });
    expect(await t.gate.startMonitoring()).toBe('retry');
    expect(t.audio.getState().unlocked).toBe(true); expect(t.store.getState().msg).toMatch(/host alarm still sounds/);
    expect(await t.gate.startMonitoring()).toBe('retry'); // clicking again is allowed and does not break the lock
    expect(t.store.getState().owner).toBe('me'); expect(t.ctx.sources).toHaveLength(1);
  });
});

`, 'gate.test: first describe');
  s = repAll(s, /* the old "await x.gate.testSound(); " calls */ 'await t.gate.testSound(); ', '', 3, 'gate.test: t.testSound');
  s = repAll(s, 'await a.gate.testSound(); ', '', 1, 'gate.test: a.testSound');
  s = repAll(s, 'await b.gate.testSound(); ', '', 1, 'gate.test: b.testSound');
  s = repAll(s, 'await n.gate.testSound(); ', '', 1, 'gate.test: n.testSound');
  if (s.includes('testSound')) throw new Miss('gate.test: a testSound call is left');
  return s;
};

const TEST_CLICK = `    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });\n`;
const gateUiTest = (s) => {
  s = between(s, `  it('shows the siren-off line, keeps Start monitoring disabled until Test sound ran`, `  it('shows Screen may sleep`,
`  it('shows the siren-off line and a Start monitoring button that works at once, with no Test sound step, then shows Siren ON', async () => {
    live(); const { gate, f } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull();
    const start = screen.getByRole('button', { name: 'Start monitoring' }) as HTMLButtonElement;
    expect(start.disabled).toBe(false); expect(start.className).toContain('min-h-11');
    expect(screen.queryByRole('button', { name: 'Test sound' })).toBeNull(); expect(screen.queryByText('Play the test sound first.')).toBeNull();
    await act(async () => { fireEvent.click(start); });
    await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull());
    expect(f.mock.calls.filter((c) => (c as unknown[])[0] === '/api/session/start')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Start monitoring' })).toBeNull();
  });
`, 'gate_ui: first test');
  s = repAll(s, TEST_CLICK, '', 2, 'gate_ui: Test sound clicks');
  s = rep(s, `expect(screen.queryByRole('button', { name: 'Test sound' })).not.toBeNull();`, `expect(screen.queryByRole('button', { name: 'Start monitoring' })).not.toBeNull(); expect(screen.queryByRole('button', { name: 'Test sound' })).toBeNull();`, 'gate_ui: red screen');
  s = rep(s, `expect(screen.getAllByRole('button', { name: 'Test sound' })).toHaveLength(1);`, `expect(screen.getAllByRole('button', { name: 'Start monitoring' })).toHaveLength(1);`, 'gate_ui: one set of controls');
  return s;
};

const muteUiTest = (s) => repAll(s, TEST_CLICK, '', 2, 'mute_ui: Test sound clicks');

const wearerUiTest = (s) => {
  s = rep(s, `const testSound = async () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });\n`, '', 'wearer_confirm_ui: helper');
  s = repAll(s, ' await testSound();', '', 5, 'wearer_confirm_ui: calls');
  if (s.includes('testSound')) throw new Miss('wearer_confirm_ui: a testSound call is left');
  return s;
};

const e2e = (s) => {
  s = rep(s, `// Design 3.7 and 3.12: Test sound first, then Start monitoring unlocks`, `// Design 3.7 and 3.12 (ADR 0083: no Test sound step): Start monitoring unlocks`, 'e2e: header');
  s = rep(s, `test('Start monitoring needs Test sound first, then unlocks the siren and tells the host'`, `test('Start monitoring is one click: it unlocks the siren and tells the host'`, 'e2e: title');
  s = rep(s, `  await expect(start).toBeDisabled();
  await expect(bar.getByText('Play the test sound first.')).toBeVisible();

  await bar.getByRole('button', { name: 'Test sound' }).click();
  await expect(start).toBeEnabled();
`, `  await expect(bar.getByRole('button', { name: 'Test sound' })).toHaveCount(0);
  await expect(bar.getByText('Play the test sound first.')).toHaveCount(0);
  await expect(start).toBeEnabled();
`, 'e2e: first test');
  s = rep(s, `  await bar.getByRole('button', { name: 'Test sound' }).click();\n  await bar.getByRole('button', { name: 'Start monitoring', exact: true }).click();`, `  await bar.getByRole('button', { name: 'Start monitoring', exact: true }).click();`, 'e2e: second test');
  return s;
};

/* ------------------------------------------------------------------ 6. new files */
const PERSIST_TEST = `// @vitest-environment jsdom
// Requirements: REQ-AUD-001
// The jacket confirmation survives a page reload (sessionStorage) and still lapses when anyone changes who wears what.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { FirefighterRow } from '../src/api/firefighters.ts';

const ROW = (id: number, node: number | null) => ({ firefighter_id: id, alias: 'FFR-0' + id, full_name: 'Person ' + id, sex: null, age_years: 30, height_cm: 170, weight_kg: 70, resting_hr: 60, max_hr: null, smoker: false, years_service: null, consent_ts: 1, consent_form_version: 'v1', active: true, node_id: node }) as unknown as FirefighterRow;
// A reload is a fresh copy of the module: the store starts again from whatever sessionStorage holds.
const reload = async () => { vi.resetModules(); return import('../src/store/wearers.ts'); };
beforeEach(() => { window.sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('the jacket confirmation after a reload', () => {
  it('is still confirmed when the same people wear the same jackets', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1), ROW(2, null)]); expect(a.startBlocked(a.wearerStore.getState())).toBe(true);
    a.confirmWearers(); expect(window.sessionStorage.getItem(a.CONFIRM_KEY)).toBe('1:1');
    const b = await reload(); b.setWearers([ROW(1, 1), ROW(2, null)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(false);
  });
  it('asks again when someone changed who wears what, even across a reload', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers();
    const b = await reload(); b.setWearers([ROW(1, null), ROW(2, 1)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('Log out forgets it, so the next login asks again', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); a.resetWearers();
    expect(window.sessionStorage.getItem(a.CONFIRM_KEY)).toBeNull();
    const b = await reload(); b.setWearers([ROW(1, 1)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('a new browser session starts without it', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); window.sessionStorage.clear(); // what closing the tab does
    const b = await reload(); b.setWearers([ROW(1, 1)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('storage that refuses falls back to memory only and never throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied'); });
    const a = await reload(); a.setWearers([ROW(1, 1)]);
    expect(() => a.confirmWearers()).not.toThrow(); expect(a.startBlocked(a.wearerStore.getState())).toBe(false);
    expect(() => a.resetWearers()).not.toThrow();
  });
});
`;

const ADR = `# ADR 0083: Start monitoring without Test sound, and the jacket confirmation kept over a reload

Status: Accepted (operator request, 2026-11-29).

Design: Rev 3.45 stays frozen. This amends ADR 0020 (the Test sound gate) and ADR 0080 (the sound bar). Dashboard only: no endpoint, migration, wire message or settings key.

## 1. Test sound is gone

ADR 0020 kept Start monitoring disabled until the Test sound tone had played. The step cost the operator a click and a line of text ("Play the test sound first.") on every page load, and the alert panel already shows every problem on screen. The browser still needs a user click before it will play audio, so Start monitoring is that click.

- \`gate.ts\`: \`testSound()\`, the \`tested\` flag and the \`needs_test\` result are removed. \`startMonitoring()\` creates the \`AudioContext\` inside the click, before its first await, resumes it, takes the audio-owner Web Lock and the wake lock, and then tells the host, in the same order as before (unlock first, host second).
- The 0.4 s, 880 Hz tone (\`TEST_TONE_S\`, \`TEST_TONE_HZ\`) now plays once as the start beep, so the operator still hears that speakers and volume work. It is not played while muted, not on a repeat click, and not in a tab that does not own the siren.
- A browser with no audio engine, or one that blocks it, shows "SIREN OFF: click to enable"; that click creates the engine if needed and tries again.
- \`AudioBar.tsx\`: no Test sound button and no hint. Start monitoring is disabled only while the jacket check (ADR 0072) is open.
- Start monitoring stays its own button. Confirming the jackets does not start it.

The host alarm is unchanged: it is the primary alarm and never depends on this page.

## 2. The jacket confirmation survives a reload

Who wears each jacket was always kept on the host. The "I confirmed it" flag (\`confirmedSig\`) lived only in page memory, so a reload asked again. It is now also kept in \`sessionStorage\` (key \`ppe-wearers-confirmed\`), as the same string. It still lapses when anyone changes who wears what, Log out clears it, and a new browser session (the next shift) starts without it. Storage that is missing or refuses leaves the old in-memory behaviour.

## 3. Reload

ADR 0020 said a reload shows the gate again and needs Test sound and Start monitoring. Now it needs one Start monitoring click, and the jacket check only if the wearers changed.
`;

/* ------------------------------------------------------------------ run */
const edits = [
  ['dashboard/src/store/wearers.ts', wearers, (s) => s.includes('CONFIRM_KEY')],
  ['dashboard/src/audio/gate.ts', gate, (s) => !s.includes('testSound') && s.includes('ensureCtx')],
  ['dashboard/src/components/AudioBar.tsx', audioBar, (s) => !s.includes('testSound')],
  ['dashboard/src/components/Shell.tsx', shell, (s) => s.includes('(P22c-2, ADR 0083)')],
  ['dashboard/src/app/runtime.ts', runtime, (s) => s.includes('start beep, wake lock')],
  ['dashboard/tests/gate.test.ts', gateTest, (s) => !s.includes('testSound')],
  ['dashboard/tests/gate_ui.test.tsx', gateUiTest, (s) => s.includes('with no Test sound step')],
  ['dashboard/tests/mute_ui.test.tsx', muteUiTest, (s) => !s.includes("name: 'Test sound'")],
  ['dashboard/tests/wearer_confirm_ui.test.tsx', wearerUiTest, (s) => !s.includes('testSound')],
  ['e2e/tests/start_monitoring.spec.ts', e2e, (s) => s.includes('Start monitoring is one click')],
];
const newFiles = [['dashboard/tests/wearer_confirm_persist.test.ts', PERSIST_TEST], ['docs/adr/0083.md', ADR]];

const plan = []; let bad = 0;
for (const [rel, fn, done] of edits) {
  const file = P(rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); bad++; continue; }
  const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n'), text = raw.replace(/\r\n/g, '\n');
  if (done(text)) { console.log(`= ${rel}: already patched`); continue; }
  try { const out = fn(text); plan.push({ rel, file, raw, out: crlf ? out.replace(/\n/g, '\r\n') : out }); console.log(`✓ ${rel}: will change`); }
  catch (e) { if (!(e instanceof Miss)) throw e; console.error(`✖ ${rel}: ${e.message}`); bad++; }
}
for (const [rel, body] of newFiles) {
  const file = P(rel);
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === body) console.log(`= ${rel}: already there`);
  else if (fs.existsSync(file)) { plan.push({ rel, file, raw: fs.readFileSync(file, 'utf8'), out: body }); console.log(`✓ ${rel}: exists, will be replaced`); }
  else { plan.push({ rel, file, raw: null, out: body }); console.log(`✓ ${rel}: will be created`); }
}
if (bad) { console.error(`\n✖ ${bad} file(s) do not match what this patch expects. Nothing was written. Send me the file(s) named above.`); process.exit(1); }
if (CHECK) { console.log(`\n--check: ${plan.length} file(s) would change. Nothing was written.`); process.exit(0); }
if (plan.length === 0) { console.log('\nNothing to do: everything is already patched.'); process.exit(0); }

const bakDir = P('.patch-backups', 'start-monitoring');
for (const { rel, file, raw, out } of plan) {
  if (raw !== null) { const b = path.join(bakDir, rel); fs.mkdirSync(path.dirname(b), { recursive: true }); if (!fs.existsSync(b)) fs.writeFileSync(b, raw); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, out);
}
console.log(`\n✓ ${plan.length} file(s) written. Backups: ${path.relative('.', bakDir) || bakDir}`);
console.log('Next: cd dashboard && npx tsc --noEmit && npx vitest run && npm run build   (the host serves dashboard/dist, so rebuild, then hard-refresh the browser)');
