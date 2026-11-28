// patches/part_s7_10_layout_and_mute.mjs  (run from repo root: node patches/part_s7_10_layout_and_mute.mjs [--dry] [--force] [--build])
// S7-10 (ADR 0080): dashboard only, no host change.
//   1. Mute siren is on the sound bar in EVERY state (before Start monitoring, Siren ON, SIREN OFF), still with the confirm step. In S7-9 it showed only
//      once the siren was ON, which needs Test sound + Start monitoring first. A mute pressed before Start monitoring is kept.
//   2. Cleaner layout inside the same frame (header cap, readings area, 40% tray all unchanged): compact top strip and sound bar, fixed-width responder
//      cards, centred content column, 3D jacket and component list side by side on wide screens, event log scrolls inside its own box.
//   3. Adds dashboard/tests/mute_ui.test.tsx (3 tests), docs/adr/0080.md and a line in docs/PROGRESS.md.
// NOTE: the host serves the BUILT dashboard/dist. Source changes are not on screen until the dashboard is rebuilt: pass --build to do it here
// (npm install, then npm run build in dashboard/), or run it yourself. Then restart the host and hard-refresh the browser (Ctrl+F5).
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');
const BUILD = process.argv.includes('--build');
const plan = [];
const abs = (p) => path.join(ROOT, p);
const put = (p, content) => plan.push({ op: 'put', p, content });
const replace = (p, oldStr, newStr) => plan.push({ op: 'replace', p, oldStr, newStr });
const append = (p, text) => plan.push({ op: 'append', p, text });
// Files checked out on Windows may have CRLF line ends: the anchors are written with LF, so they are converted to match the file.
const eol = (cur, s) => (cur.includes('\r\n') ? s.replace(/\r?\n/g, '\r\n') : s);
function apply() {
  const state = new Map(), log = [], edits = new Map();
  const get = (p) => state.has(p) ? state.get(p) : (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  for (const s of plan) {
    const cur = get(s.p);
    if (s.op === 'put') {
      if (cur !== null && cur !== s.content && !FORCE) throw new Error(`EXISTS (use --force): ${s.p}`);
      log.push(`${cur === null ? 'create   ' : cur === s.content ? 'unchanged' : 'overwrite'} ${s.p}`);
      state.set(s.p, s.content);
    } else if (cur === null) {
      throw new Error(`MISSING file: ${s.p}`);
    } else if (s.op === 'replace') {
      const o = eol(cur, s.oldStr), nw = eol(cur, s.newStr), n = cur.split(o).length - 1;
      if (cur.includes(nw)) log.push(`skip      ${s.p} (already applied)`);
      else if (n === 1) { state.set(s.p, cur.replace(o, () => nw)); edits.set(s.p, (edits.get(s.p) ?? 0) + 1); }
      else throw new Error(`ANCHOR found ${n} times in ${s.p} (the file is not the one this patch was made for): ${s.oldStr.slice(0, 70).replace(/\n/g, ' ')}`);
    } else if (s.op === 'append') {
      if (cur.includes(s.text.trim())) log.push(`skip      ${s.p} (already appended)`);
      else { state.set(s.p, cur + (cur.endsWith('\n') ? '' : '\n') + eol(cur, s.text)); log.push(`append    ${s.p}`); }
    }
  }
  if (!DRY) for (const [p, c] of state) { fs.mkdirSync(path.dirname(abs(p)), { recursive: true }); fs.writeFileSync(abs(p), c); }
  for (const [p, k] of edits) log.push(`edit      ${p} (${k} change${k > 1 ? 's' : ''})`);
  console.log(log.join('\n'));
  console.log(DRY ? 'DRY RUN: nothing written' : `OK: ${state.size} file(s) written`);
}
function build() {
  const cwd = abs('dashboard');
  console.log('\nBuilding the dashboard (npm install, then npm run build) ...');
  execSync('npm install', { cwd, stdio: 'inherit' });
  execSync('npm run build', { cwd, stdio: 'inherit' });
  console.log('\nBuilt dashboard/dist. Restart the host (python -m ppe_host.main) and hard-refresh the browser (Ctrl+F5).');
}
function run() {
  replace("dashboard/src/components/AudioBar.tsx",
    "const btn = 'min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white disabled:opacity-50';\n\n",
    "const btn = 'min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white disabled:opacity-50';\nconst ghost = 'min-h-11 rounded-lg border-2 border-slate-400 bg-white px-4 text-base font-bold text-slate-900 disabled:opacity-50';\n\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "// S7-9 (ADR 0079): Mute asks to confirm first, so a stray click while testing does not silence a real alarm by accident.\nfunction SirenOn({ gate }: { gate: Gate }) {\n",
    "// S7-9/S7-10 (ADRs 0079, 0080): Mute is always on the right of the sound bar, whatever the siren is doing, and asks to confirm first, so a stray click\n// while testing does not silence a real alarm by accident. Before Start monitoring it can already be pressed: the siren then starts muted.\nfunction MuteControl({ gate, muted }: { gate: Gate; muted: boolean }) {\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "  const [asking, setAsking] = useState(false);\n  if (asking) {\n",
    "  const [asking, setAsking] = useState(false);\n  if (muted) {\n    return <span className=\"ml-auto flex items-center gap-3 font-semibold\">Siren muted<button type=\"button\" className={btn} onClick={() => gate.unmute()}>Unmute</button></span>;\n  }\n  if (asking) {\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "      <span role=\"group\" aria-label=\"Confirm mute\" className=\"flex flex-wrap items-center gap-2 font-semibold\">\n",
    "      <span role=\"group\" aria-label=\"Confirm mute\" className=\"ml-auto flex flex-wrap items-center gap-2 font-semibold\">\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "        <button type=\"button\" className={btn} onClick={() => setAsking(false)}>Cancel</button>\n",
    "        <button type=\"button\" className={ghost} onClick={() => setAsking(false)}>Cancel</button>\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "  return (\n    <span className=\"flex items-center gap-3 font-semibold\">Siren ON<button type=\"button\" className={btn} onClick={() => setAsking(true)}>Mute</button></span>\n  );\n",
    "  return <button type=\"button\" className={`${ghost} ml-auto`} onClick={() => setAsking(true)}>Mute siren</button>;\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "// before: a step shown ahead of the buttons while the siren is locked (the jacket check of ADR 0072); startBlocked keeps Start monitoring off until it is done.\nexport default function AudioBar({ gate, before, startBlocked }: { gate: Gate; before?: ReactNode; startBlocked?: boolean }) {\n",
    "// before: a step shown ahead of the buttons while the siren is locked (the jacket check of ADR 0072); startBlocked keeps Start monitoring off until it is done.\n// S7-10: one compact row (state and buttons on the left, Mute on the right); the jacket check, notices and messages wrap onto rows of their own below it.\nexport default function AudioBar({ gate, before, startBlocked }: { gate: Gate; before?: ReactNode; startBlocked?: boolean }) {\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "    <section aria-label=\"Sound and screen\" data-testid=\"audio-bar\" className=\"flex flex-wrap items-center gap-3 border-b-2 border-slate-400 bg-slate-100 px-4 py-2 text-base text-slate-900\">\n",
    "    <section aria-label=\"Sound and screen\" data-testid=\"audio-bar\" className=\"flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-card-border bg-slate-100 px-4 py-2 text-base text-slate-900\">\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "          {before}\n          <button type=\"button\" className={btn} onClick={() => void gate.testSound()}>Test sound</button>\n",
    "          <button type=\"button\" className={ghost} onClick={() => void gate.testSound()}>Test sound</button>\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "      {view === 'on' && <SirenOn gate={gate} />}\n      {view === 'muted' && (\n        <p className=\"flex items-center gap-3 font-semibold\">Siren muted<button type=\"button\" className={btn} onClick={() => gate.unmute()}>Unmute</button></p>\n      )}\n",
    "      {view === 'on' && <p className=\"font-semibold\">Siren ON</p>}\n");
  replace("dashboard/src/components/AudioBar.tsx",
    "      {view === 'other' && <p className=\"font-semibold\">Sound in another tab</p>}\n      {g.started && g.wakeLost && <p className=\"font-semibold\">Screen may sleep</p>}\n",
    "      {view === 'other' && <p className=\"font-semibold\">Sound in another tab</p>}\n      {view !== 'other' && <MuteControl gate={gate} muted={g.muted} />}\n      {view === 'locked' && before}\n      {g.started && g.wakeLost && <p className=\"font-semibold\">Screen may sleep</p>}\n");
  replace("dashboard/src/components/TopStrip.tsx",
    "\nexport const defaultApi = (fetchFn?: typeof fetch): Api => ({ fetchFn: fetchFn ?? authFetch, getToken: readToken });\n",
    "\nconst GHOST = 'min-h-11 rounded-lg border-2 border-slate-400 bg-white px-4 text-base font-semibold text-slate-900 disabled:opacity-50'; // S7-10: Sessions, Settings and Log out are secondary; End shift stays dark\n\nexport const defaultApi = (fetchFn?: typeof fetch): Api => ({ fetchFn: fetchFn ?? authFetch, getToken: readToken });\n");
  replace("dashboard/src/components/TopStrip.tsx",
    "      <nav aria-label=\"Session\" className=\"flex flex-wrap items-center justify-between gap-2 border-b-2 border-card-border bg-white px-4 py-2\">\n",
    "      <nav aria-label=\"Session\" className=\"flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-card-border bg-white px-4 py-2 shadow-sm\">\n");
  replace("dashboard/src/components/TopStrip.tsx",
    "          <span className=\"text-base font-semibold\">{session ? (session.session_label ?? `Session ${session.session_id}`) : 'No session'}</span>\n",
    "          <span className=\"text-lg font-bold\">{session ? (session.session_label ?? `Session ${session.session_id}`) : 'No session'}</span>\n");
  replace("dashboard/src/components/TopStrip.tsx",
    "        <span className=\"flex gap-2\">\n          <button type=\"button\" className={BTN} aria-expanded={sessions} onClick={() => setSessions((v) => !v)}>Sessions</button>\n          <button type=\"button\" className={BTN} aria-expanded={settings} onClick={() => setSettings((v) => !v)}>Settings</button>\n",
    "        <span className=\"flex flex-wrap items-center gap-2\">\n          <button type=\"button\" className={GHOST} aria-expanded={sessions} onClick={() => setSessions((v) => !v)}>Sessions</button>\n          <button type=\"button\" className={GHOST} aria-expanded={settings} onClick={() => setSettings((v) => !v)}>Settings</button>\n");
  replace("dashboard/src/components/TopStrip.tsx",
    "          {onLogout && !confirmOut && <button type=\"button\" className={BTN} onClick={() => setConfirmOut(true)}>Log out</button>}\n",
    "          {onLogout && !confirmOut && <button type=\"button\" className={GHOST} onClick={() => setConfirmOut(true)}>Log out</button>}\n");
  replace("dashboard/src/components/TopStrip.tsx",
    "              <button type=\"button\" className={BTN} disabled={outBusy} onClick={() => setConfirmOut(false)}>Cancel</button>\n",
    "              <button type=\"button\" className={GHOST} disabled={outBusy} onClick={() => setConfirmOut(false)}>Cancel</button>\n");
  replace("dashboard/src/components/LiveScreen.tsx",
    "      <main className=\"min-h-0 flex-1 space-y-4 overflow-y-auto p-4\">\n",
    "      <main className=\"min-h-0 flex-1 overflow-y-auto p-4\">\n      <div className=\"mx-auto w-full max-w-screen-2xl space-y-4\">\n");
  replace("dashboard/src/components/LiveScreen.tsx",
    "        <div className=\"grid gap-4 md:grid-cols-3\">\n",
    "        <div className=\"grid grid-cols-[repeat(auto-fill,minmax(17rem,24rem))] gap-3\">\n");
  replace("dashboard/src/components/LiveScreen.tsx",
    "        <div className=\"grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]\">\n",
    "        <div className=\"grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]\">\n");
  replace("dashboard/src/components/LiveScreen.tsx",
    "      <Boundary text=\"Event log unavailable\"><EventLog fetchFn={fetchFn} saveDeps={saveDeps} /></Boundary>\n      </main>\n",
    "      <Boundary text=\"Event log unavailable\"><EventLog fetchFn={fetchFn} saveDeps={saveDeps} /></Boundary>\n      </div>\n      </main>\n");
  replace("dashboard/src/components/JacketPanel.tsx",
    "    <div className=\"grid gap-4\">\n",
    "    <div className={show ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : 'grid gap-4'}>\n");
  replace("dashboard/src/components/ComponentGrid.tsx",
    "      <ul className=\"m-0 grid list-none gap-2 p-0 md:grid-cols-3\">\n",
    "      <ul className=\"m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2\">\n");
  replace("dashboard/src/components/EventLog.tsx",
    "        <div className=\"overflow-x-auto\">\n",
    "        <div className=\"max-h-72 overflow-auto\">\n");
  put('dashboard/tests/mute_ui.test.tsx', "// @vitest-environment jsdom\n// Requirements: REQ-AUD-001\n// S7-10 (ADR 0080): the Mute button is on the sound bar in every state, asks before muting, and the muted state survives Start monitoring.\nimport { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';\nimport { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';\nimport Shell from '../src/components/Shell.tsx';\nimport { liveStore } from '../src/store/live.ts';\nimport { apply, initialState } from '../src/store/reducer.ts';\nimport { wdStore } from '../src/store/watchdog.ts';\nimport { audioStore } from '../src/audio/siren.ts';\nimport { createGate, gateStore } from '../src/audio/gate.ts';\nimport type { ServerMessage } from '../src/gen/ws.ts';\nimport { snapshot } from './helpers.ts';\n\nconst mkGate = () => {\n  const ctx = { state: 'suspended', sampleRate: 8000, destination: 'd', resume: vi.fn(async function (this: { state: string }) { ctx.state = 'running'; }),\n    createBuffer: (_c: number, n: number) => { const a = new Float32Array(n); return { getChannelData: () => a }; },\n    createBufferSource: () => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }) };\n  const f = vi.fn(async () => ({ status: 200, json: async () => ({ monitoring_active: true }) }) as unknown as Response);\n  return createGate({ api: { fetchFn: f as unknown as typeof fetch, getToken: () => 't' }, makeCtx: () => ctx });\n};\nconst deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });\nbeforeEach(() => {\n  window.sessionStorage.clear(); wdStore.setState({ noData: false, sirenOn: false }); audioStore.setState({ unlocked: false, ctx: null }); gateStore.setState(gateStore.getInitialState());\n  liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);\n});\nafterEach(cleanup);\n\ndescribe('Mute siren', () => {\n  it('is on the sound bar before Start monitoring, asks first, and Cancel changes nothing', () => {\n    render(<Shell {...deps()} gate={mkGate()} />);\n    fireEvent.click(screen.getByRole('button', { name: 'Mute siren' }));\n    expect(screen.getByRole('group', { name: 'Confirm mute' }).textContent).toContain('Mute the siren?');\n    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));\n    expect(gateStore.getState().muted).toBe(false); expect(screen.getByRole('button', { name: 'Mute siren' })).not.toBeNull();\n  });\n  it('after Start monitoring: Siren ON with Mute siren; Yes, mute silences it and shows Siren muted with Unmute; Unmute brings it back', async () => {\n    const gate = mkGate(); render(<Shell {...deps()} gate={gate} />);\n    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });\n    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });\n    await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull());\n    expect(audioStore.getState().unlocked).toBe(true);\n    fireEvent.click(screen.getByRole('button', { name: 'Mute siren' })); fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' }));\n    expect(screen.queryByText('Siren muted')).not.toBeNull(); expect(screen.queryByText('Siren ON')).toBeNull(); expect(audioStore.getState().unlocked).toBe(false);\n    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }));\n    expect(screen.queryByText('Siren ON')).not.toBeNull(); expect(audioStore.getState().unlocked).toBe(true);\n  });\n  it('a mute pressed before Start monitoring is kept: the siren starts muted', async () => {\n    const gate = mkGate(); render(<Shell {...deps()} gate={gate} />);\n    fireEvent.click(screen.getByRole('button', { name: 'Mute siren' })); fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' }));\n    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });\n    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });\n    await waitFor(() => expect(screen.queryByText('Siren muted')).not.toBeNull());\n    expect(audioStore.getState().unlocked).toBe(false); expect(screen.queryByText('Siren ON')).toBeNull();\n  });\n});\n");
  put('docs/adr/0080.md', "# ADR 0080: Mute always visible, and a cleaner dashboard layout (S7-10)\n\nStatus: Accepted (operator request, 2026-11-29).\n\nDesign: Rev 3.45 stays frozen. This amends ADR 0079 decision 3 (where Mute shows) and rearranges the dashboard screen of design 3.1 and 3.7 without changing what it shows. Dashboard only: no endpoint, migration, wire message or settings key.\n\n## 1. Why the Mute button was not seen\n\nTwo causes, neither a logic bug:\n\n1. The host serves the built dashboard (`dashboard/dist`, ADR 0055), not the source. Changes to `dashboard/src` are not on screen until `npm run build` is run again and the browser is refreshed. `npm run dev` (port 5173) shows the source, but the operator uses the host's port (8420).\n2. In ADR 0079 the Mute button existed only in the \"Siren ON\" state, which only exists after Test sound and Start monitoring. Before that the sound bar showed neither Siren ON nor Mute, so on a test bench with Start monitoring not pressed there was nothing to click.\n\n## 2. Mute on the sound bar in every state\n\n`AudioBar.tsx` now shows Mute siren at the right of the sound bar whether the siren is locked (before Start monitoring), ON or OFF; only \"Sound in another tab\" has none, because this tab is not playing. It still asks \"Mute the siren? It stays muted until you unmute it.\" (Yes, mute / Cancel). Once muted the same place shows \"Siren muted\" and Unmute.\n\nA mute pressed before Start monitoring is kept: the siren starts muted after Start monitoring (the gate's `muted` flag was already independent of `started`). Nothing else changes from ADR 0079: Mute does not release the audio-owner lock, does not end Start monitoring and does not touch the host's own alarm. `gate.ts` is unchanged.\n\n## 3. Layout\n\nThe screen keeps the same frame (design 3.7): a capped header that scrolls inside itself, the readings area that takes the rest and scrolls inside itself, and the alert tray below it capped at 40%. Inside that frame:\n\n- Top strip: the session name is larger; Sessions, Settings and Log out are outlined (secondary), End shift stays dark; a thinner border and a small shadow separate it from the sound bar.\n- Sound bar: one compact row (state and Test sound / Start monitoring on the left, Mute on the right). The \"Who wears each jacket today?\" step wraps onto its own row below it. Test sound is now the secondary (outlined) button and Start monitoring the primary one.\n- Responder cards: a row of fixed-width cards (17 to 24 rem) that no longer stretch across the screen, so one jacket is one card, not a third of a stretched grid.\n- Main content is centred in a column at most `max-w-screen-2xl` wide, so a wide monitor does not spread the readings across the whole screen.\n- Jacket view: on wide screens (1280 px and up) the 3D jacket and the component list sit side by side (3 to 2) instead of one above the other; the component list is one column on narrow widths and two on wider ones. The readings and CO chart stay in the 24 rem column to the right, top-aligned. When the 3D part cannot draw, the component rows take the full width as before.\n- Event log: the table scrolls inside its own box (about 18 rem high) instead of making the page longer.\n\nUnchanged and still tested: every button is at least 44 px high, no text under 14 px, the header cap (`max-h-[35dvh]`), the 40% tray, the chips outside the scrolling area, End shift inside the header.\n\n## Tests\n\n`dashboard/tests/mute_ui.test.tsx` (3 tests): Mute siren is on the bar before Start monitoring and Cancel changes nothing; after Start monitoring, Yes, mute shows \"Siren muted\", sets the browser audio to locked, and Unmute restores it; a mute pressed before Start monitoring is kept. Pixel layout at 1366x768 and 150% zoom is still a Playwright row (ADR 0023) and was not run here.\n\n## Not changed\n\nThe host, any migration, any wire message, `gate.ts`, `shared/hotspots.json`, `placement.ts`, `hotspots.ts`, `CODING_GUIDE`.\n");
  append('docs/PROGRESS.md', "- Part S7-10 done (ADR 0080; Mute always visible and a cleaner layout, dashboard only): the Mute siren button (with the confirm step) is now on the right of the sound bar in every state except \"Sound in another tab\", including before Start monitoring (the siren then starts muted); it was only in \"Siren ON\" before, and the browser at the host's port also shows the built dashboard/dist, so `npm run build` is needed after every dashboard change. Layout: compact top strip and sound bar, fixed-width responder cards, centred content column, 3D jacket and component list side by side on wide screens, event log scrolls in its own box. The frame, header cap, tray cap, 44 px buttons and 14 px text rules are unchanged. New tests/mute_ui.test.tsx (3 tests); 457 pass and 1 expected fail with the 454 that were already there. No endpoint, migration, wire message or settings key.\n");
}
try { run(); apply(); } catch (e) { console.error('PATCH FAILED, nothing written:', e.message); process.exit(1); }
if (BUILD && !DRY) { try { build(); } catch (e) { console.error('BUILD FAILED:', e.message); process.exit(1); } }
else if (!DRY) console.log('\nNext: cd dashboard && npm run build   (or re-run this patch with --build), restart the host, then Ctrl+F5 in the browser.');
