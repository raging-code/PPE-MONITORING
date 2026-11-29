// patch-ui-smooth.mjs
// Second smoothness pass: less text on the Start monitoring bar, gentle motion, and a few more performance fixes. No data changes, no host changes.
//
//  A. Text removed (the dropdowns and the buttons stay)
//     - WearerConfirm.tsx: "Who wears each jacket today? Confirm before Start monitoring." and the "FF-01" label in front of each dropdown
//       (the dropdown keeps its accessible name "Firefighter for FF-01" and shows FF-01 as a hover tooltip).
//     - AudioBar.tsx: "Browser siren off: click Start monitoring" and "Confirm who wears the jackets first." (the Start monitoring button stays;
//       it is still greyed out until the jackets are confirmed). The red NO LIVE DATA screen shows this same bar, so it loses the line too.
//     - The tests and e2e specs that looked for those lines now check that they are gone.
//  B. Subtle motion (all of it is off when the system asks for reduced motion)
//     - index.css: buttons and dropdowns ease their colour changes and press in a little; alert cards, the zone pop-up and the jacket-check bar rise in;
//       dialogs fade and pop in; the page frame fades in; smooth anchor scrolling.
//     - Jacket3D.tsx: a marker now eases its size and glow when you point at it, press it or its state changes, instead of jumping.
//     - JacketPanel.tsx: the 3D stage fades in when the jacket has loaded, instead of popping in.
//  C. Performance
//     - The red/yellow card flash is still 1 Hz but is drawn in 6 steps per half second instead of 60 repaints a second (index.css).
//     - EventLog.tsx's slot in LiveScreen: memoised, and the browser skips drawing it while it is off screen (content-visibility).
//     - CoChart.tsx: the line, peak and average are worked out once per reading, not again on every move of the mouse over the chart.
//     - index.html: the page is dark from the first paint (no white flash while the script loads).
//
// Not changed: the 3D model file, the host, the data flow. Look-changing ideas are left out on purpose (see the notes after the run).
//
// Usage: put this file in the repo root (PPE-MONITORING-main/, next to dashboard/) and run
//     node patch-ui-smooth.mjs --check     (report only, writes nothing)
//     node patch-ui-smooth.mjs             (apply)
// Safe to run twice. Nothing is written unless every file matches what the patch expects. CRLF is kept.
// Backups of every changed file go to .patch-backups/ui-smooth/ (delete that folder when you are happy).
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const root = ['.', '..'].find((r) => fs.existsSync(path.join(r, 'dashboard', 'src', 'components', 'AudioBar.tsx')));
if (root === undefined) { console.error('✖ Cannot find dashboard/src/components/AudioBar.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const P = (...a) => path.join(root, ...a);

class Miss extends Error {}
// Replace `a` by `b`; `a` must occur exactly once.
const rep = (s, a, b, what) => {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Miss(`${what ?? a.slice(0, 70).replace(/\n/g, '⏎')}: expected 1 match, found ${n}`);
  return s.replace(a, () => b);
};
const chain = (...fns) => (s) => fns.reduce((t, f) => f(t), s);

/* ------------------------------------------------------------------ A. text */
const audioBar = (s) => rep(s,
`      {view === 'locked' && !monitoring && (
        <>
          <p className="flex items-center gap-2 font-semibold"><span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />Browser siren off: click Start monitoring</p>
          <button type="button" className={btn} disabled={!!startBlocked} onClick={() => void gate.startMonitoring()}>Start monitoring</button>
          {startBlocked && <p className="text-muted">Confirm who wears the jackets first.</p>}
        </>
      )}
`,
`      {view === 'locked' && !monitoring && <button type="button" className={btn} disabled={!!startBlocked} onClick={() => void gate.startMonitoring()}>Start monitoring</button>}
`, 'AudioBar: Start monitoring block');

const wearer = chain(
  (s) => rep(s, `      <p className="font-semibold">Who wears each jacket today? Confirm before Start monitoring.</p>\n`, '', 'WearerConfirm: heading line'),
  (s) => rep(s,
    `<label key={n.node_id} className="flex items-center gap-2"><span className="font-semibold">{n.alias}</span>\n            <select aria-label=`,
    `<label key={n.node_id} className="flex items-center gap-2">\n            <select title={n.alias} aria-label=`, 'WearerConfirm: alias label'),
  (s) => rep(s,
    `<div role="group" aria-label="Who wears the jackets today" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface px-4 py-1.5">`,
    `<div role="group" aria-label="Who wears the jackets today" className="enter flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface px-4 py-1.5">`, 'WearerConfirm: group'),
);

/* tests and e2e that looked for the removed lines */
const tGate = chain(
  (s) => rep(s, `expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull();`, `expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull();`, 'gate_ui line 1'),
  (s) => rep(s, `expect(screen.getAllByText('Browser siren off: click Start monitoring')).toHaveLength(1);`, `expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull();`, 'gate_ui line 2'),
);
const tMonitoring = (s) => rep(s, `expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull();`, `expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull();`, 'monitoring_state_ui');
const tNewShift = chain(
  (s) => rep(s, `expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull(); expect(startBtn().disabled).toBe(true);`, `expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull(); expect(startBtn().disabled).toBe(true);`, 'new_shift_ui line 1'),
  (s) => rep(s, `expect(screen.queryByText('Confirm who wears the jackets first.')).not.toBeNull();`, `expect(screen.queryByText('Confirm who wears the jackets first.')).toBeNull();`, 'new_shift_ui line 2'),
  (s) => rep(s, `await waitFor(() => expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull());`, `await waitFor(() => expect(startBtn().disabled).toBe(true));`, 'new_shift_ui line 3'),
);
const tWearer = (s) => rep(s, `expect(screen.queryByText('Confirm who wears the jackets first.')).not.toBeNull();`, `expect(screen.queryByText('Confirm who wears the jackets first.')).toBeNull();`, 'wearer_confirm_ui');
const eStart = (s) => rep(s, `await expect(bar.getByText('Browser siren off: click Start monitoring')).toBeVisible();`, `await expect(bar.getByText('Browser siren off: click Start monitoring')).toHaveCount(0);`, 'start_monitoring.spec');
const eNoLive = chain(
  (s) => rep(s, `test('before Start monitoring the red screen says the browser siren is off'`, `test('before Start monitoring the red screen offers the Start monitoring button'`, 'no_live_data.spec title'),
  (s) => rep(s, `await expect(noLiveData(page).getByText('Browser siren off: click Start monitoring')).toBeVisible();`, `await expect(noLiveData(page).getByRole('button', { name: 'Start monitoring', exact: true })).toBeVisible();`, 'no_live_data.spec line'),
);

/* ------------------------------------------------------------------ B. motion */
const FLASH_OLD = `.flash { animation: card-flash 1s linear infinite; }`;
const CSS_BLOCK = `
/* ui-smooth: gentle motion. It changes no data and no colour of a level. Every rule here is off when the system asks for reduced motion. */
html { scroll-behavior: smooth; background: var(--color-canvas); }
@layer base {
  button, select, summary { transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, filter 0.16s ease, opacity 0.16s ease, transform 0.12s ease; }
  button:not(:disabled):active { transform: scale(0.985); }
}
@keyframes rise-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes pop-in { from { opacity: 0; transform: translateY(10px) scale(0.97); } to { opacity: 1; transform: none; } }
.enter { animation: rise-in 0.38s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }
.enter-fade { animation: fade-in 0.3s ease-out backwards; }
.pop { animation: pop-in 0.22s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }
.enter.flash { animation: rise-in 0.38s cubic-bezier(0.2, 0.7, 0.2, 1) backwards, card-flash 1s steps(6, end) infinite; }
/* The event log is far down the page: the browser skips drawing it until it is near the screen. */
.defer { content-visibility: auto; contain-intrinsic-size: auto 640px; }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .enter, .enter-fade, .pop { animation: none; }
  .enter.flash { animation: none; border-color: var(--flash-on, var(--color-fg)); border-width: 6px; }
  button, select, summary { transition: none; }
  button:not(:disabled):active { transform: none; }
}
`;
const css = chain(
  (s) => rep(s, FLASH_OLD, `.flash { animation: card-flash 1s steps(6, end) infinite; } /* still 1 Hz: drawn in 6 steps per half second, not 60 repaints a second */`, 'index.css: flash'),
  (s) => (s.endsWith('\n') ? s : s + '\n') + CSS_BLOCK,
);

const alertCard = (s) => rep(s,
  `className={cn('rounded-card border-2 bg-surface p-5 text-fg shadow-lg shadow-black/30',`,
  `className={cn('enter rounded-card border-2 bg-surface p-5 text-fg shadow-lg shadow-black/30',`, 'AlertCard: class');
const shell = (s) => rep(s, `data-testid="frame" className="flex min-h-dvh flex-col text-fg"`, `data-testid="frame" className="enter-fade flex min-h-dvh flex-col text-fg"`, 'Shell: frame');
const modal = chain(
  (s) => rep(s, `className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"`, `className="enter-fade fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"`, 'Modal: backdrop'),
  (s) => rep(s, `className="max-h-[90vh] w-full max-w-2xl`, `className="pop max-h-[90vh] w-full max-w-2xl`, 'Modal: dialog'),
);
const panel = chain(
  (s) => rep(s,
    `<Jacket3D states={states} focus={focus} onFocus={pick} view={view} onReady={onReady} onFail={onFail} />`,
    `<div className={\`h-full w-full transition-opacity duration-700 ease-out motion-reduce:transition-none \${state === 'ready' ? 'opacity-100' : 'opacity-0'}\`}>
                    <Jacket3D states={states} focus={focus} onFocus={pick} view={view} onReady={onReady} onFail={onFail} />
                  </div>`, 'JacketPanel: stage fade'),
  (s) => rep(s, `{focusZone && <div className="mt-3 xl:absolute xl:left-4 xl:top-4 xl:mt-0">`, `{focusZone && <div className="enter mt-3 xl:absolute xl:left-4 xl:top-4 xl:mt-0">`, 'JacketPanel: zone info'),
);

const jacket3d = chain(
  (s) => rep(s, `import type { Group, Object3D, WebGLRendererParameters } from 'three';`, `import type { Group, MeshBasicMaterial, Object3D, WebGLRendererParameters } from 'three';`, 'Jacket3D: import'),
  (s) => rep(s, `const DRAG_SHARP = 0.65;`, `const EASE = 14; // how quickly a marker settles on its new size and glow (per second); 1 / 14 s is about a tenth of a second
const DRAG_SHARP = 0.65;`, 'Jacket3D: constant'),
  (s) => rep(s,
    `  const { gl, camera } = useThree(), [hot, setHot] = useState(false), c = ZONE_LOOK[z.tone].color;`,
    `  const { gl, camera, invalidate } = useThree(), [hot, setHot] = useState(false), c = ZONE_LOOK[z.tone].color;
  // The size and the glow ease to where they should be (ui-smooth) instead of jumping. They are set on the objects, not as props, so React never resets them mid-way.
  const grp = useRef<Group>(null), halo = useRef<MeshBasicMaterial>(null), core = useRef<MeshBasicMaterial>(null), now = useRef({ s: 1, h: 0, c: 0 });
  const calm = useRef(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);`, 'Marker: hooks'),
  (s) => rep(s,
`  return (
    <group position={lifted(z.spot)} scale={focused ? 1.4 : 1} onClick={click} onPointerOver={over} onPointerOut={out}>
      <mesh><sphereGeometry args={[3.2, 24, 16]} /><meshBasicMaterial color={c} transparent opacity={lit ? (fine ? 0.3 : 0.4) : 0} depthWrite={false} toneMapped={false} /></mesh>
      <mesh><sphereGeometry args={[1.4, 24, 16]} /><meshBasicMaterial color={c} transparent opacity={lit ? 1 : 0} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  );`,
`  const goal = { s: focused ? 1.4 : 1, h: lit ? (fine ? 0.3 : 0.4) : 0, c: lit ? 1 : 0 };
  useEffect(() => { invalidate(); }, [goal.s, goal.h, goal.c, invalidate]);
  useFrame((_, dt) => {
    const a = now.current, k = calm.current ? 1 : 1 - Math.exp(-EASE * Math.min(dt, 0.1));
    a.s += (goal.s - a.s) * k; a.h += (goal.h - a.h) * k; a.c += (goal.c - a.c) * k;
    const done = Math.abs(goal.s - a.s) < 0.002 && Math.abs(goal.h - a.h) < 0.002 && Math.abs(goal.c - a.c) < 0.002;
    if (done) { a.s = goal.s; a.h = goal.h; a.c = goal.c; }
    grp.current?.scale.setScalar(a.s);
    if (halo.current) halo.current.opacity = a.h;
    if (core.current) core.current.opacity = a.c;
    if (!done) invalidate();
  });
  return (
    <group ref={grp} position={lifted(z.spot)} onClick={click} onPointerOver={over} onPointerOut={out}>
      <mesh><sphereGeometry args={[3.2, 24, 16]} /><meshBasicMaterial ref={halo} color={c} transparent opacity={0} depthWrite={false} toneMapped={false} /></mesh>
      <mesh><sphereGeometry args={[1.4, 24, 16]} /><meshBasicMaterial ref={core} color={c} transparent opacity={0} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  );`, 'Marker: return'),
);

/* ------------------------------------------------------------------ C. performance */
const live = chain(
  (s) => rep(s, `import { useEffect, useMemo, type ComponentType } from 'react';`, `import { memo, useEffect, useMemo, type ComponentType } from 'react';`, 'LiveScreen: react import'),
  (s) => rep(s, `import EventLog from './EventLog.tsx';`, `import EventLogBase from './EventLog.tsx';`, 'LiveScreen: EventLog import'),
  (s) => rep(s, `import { useWearers } from '../store/wearers.ts'; // S8-2b: the alias of the firefighter on each jacket\n`,
    `import { useWearers } from '../store/wearers.ts'; // S8-2b: the alias of the firefighter on each jacket\n\nconst EventLog = memo(EventLogBase); // ui-smooth: a new reading does not redraw the log (it has its own data)\n`, 'LiveScreen: memo'),
  (s) => rep(s,
    `<Boundary text="Event log unavailable"><EventLog fetchFn={fetchFn} saveDeps={saveDeps} /></Boundary>`,
    `<div className="defer"><Boundary text="Event log unavailable"><EventLog fetchFn={fetchFn} saveDeps={saveDeps} /></Boundary></div>`, 'LiveScreen: defer'),
);

const coChart = chain(
  (s) => rep(s, `import { useState, type PointerEvent } from 'react';`, `import { useMemo, useState, type PointerEvent } from 'react';`, 'CoChart: import'),
  (s) => rep(s,
`  const p = plot(history, now, limits), mins = TREND_WINDOW_MS / 60000, from = now - TREND_WINDOW_MS;
  const pts = (history ?? []).filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[0] >= from && q[0] <= now).map((q) => [q[0], Math.min(Math.max(q[1], 0), limits.clampMax)]);
  const top = Math.max(limits.danger, ...pts.map((q) => q[1])), yOf = (ppm: number) => 4 + (1 - ppm / top) * 92; // the same scale as plot() in alerts/trend.ts
  const peak = Math.max(0, ...pts.map((q) => q[1])), avg = pts.length ? pts.reduce((a, q) => a + q[1], 0) / pts.length : 0;
`,
`  const mins = TREND_WINDOW_MS / 60000, from = now - TREND_WINDOW_MS;
  // ui-smooth: worked out once per reading; moving the mouse over the chart only changes the hover and reuses these.
  const { p, pts, top, peak, avg } = useMemo(() => {
    const p = plot(history, now, limits), lo = now - TREND_WINDOW_MS;
    const pts = (history ?? []).filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[0] >= lo && q[0] <= now).map((q) => [q[0], Math.min(Math.max(q[1], 0), limits.clampMax)]);
    const top = Math.max(limits.danger, ...pts.map((q) => q[1])), peak = Math.max(0, ...pts.map((q) => q[1])), avg = pts.length ? pts.reduce((a, q) => a + q[1], 0) / pts.length : 0;
    return { p, pts, top, peak, avg };
  }, [history, now, limits]);
  const yOf = (ppm: number) => 4 + (1 - ppm / top) * 92; // the same scale as plot() in alerts/trend.ts
`, 'CoChart: compute'),
);

const indexHtml = (s) => rep(s, `    <title>PPE Monitoring</title>\n`,
  `    <meta name="color-scheme" content="dark" />\n    <meta name="theme-color" content="#07080a" />\n    <style>html, body { background: #07080a; }</style>\n    <title>PPE Monitoring</title>\n`, 'index.html: dark first paint');

/* ------------------------------------------------------------------ run */
const edits = [
  ['dashboard/src/components/AudioBar.tsx', audioBar, (t) => !t.includes('Browser siren off: click Start monitoring')],
  ['dashboard/src/components/WearerConfirm.tsx', wearer, (t) => !t.includes('Who wears each jacket today? Confirm')],
  ['dashboard/tests/gate_ui.test.tsx', tGate, (t) => !t.includes(`getAllByText('Browser siren off`) && !/queryByText\('Browser siren off: click Start monitoring'\)\)\.not\.toBeNull/.test(t)],
  ['dashboard/tests/monitoring_state_ui.test.tsx', tMonitoring, (t) => !/queryByText\('Browser siren off: click Start monitoring'\)\)\.not\.toBeNull/.test(t)],
  ['dashboard/tests/new_shift_ui.test.tsx', tNewShift, (t) => !/queryByText\('(Browser siren off: click Start monitoring|Confirm who wears the jackets first\.)'\)\)\.not\.toBeNull/.test(t)],
  ['dashboard/tests/wearer_confirm_ui.test.tsx', tWearer, (t) => !/queryByText\('Confirm who wears the jackets first\.'\)\)\.not\.toBeNull/.test(t)],
  ['e2e/tests/start_monitoring.spec.ts', eStart, (t) => !t.includes(`getByText('Browser siren off: click Start monitoring')).toBeVisible()`)],
  ['e2e/tests/no_live_data.spec.ts', eNoLive, (t) => !t.includes(`the red screen says the browser siren is off`)],
  ['dashboard/src/index.css', css, (t) => t.includes('/* ui-smooth:')],
  ['dashboard/src/components/AlertCard.tsx', alertCard, (t) => t.includes(`cn('enter rounded-card`)],
  ['dashboard/src/components/Shell.tsx', shell, (t) => t.includes('className="enter-fade flex min-h-dvh')],
  ['dashboard/src/components/Modal.tsx', modal, (t) => t.includes('"pop max-h-[90vh]')],
  ['dashboard/src/components/JacketPanel.tsx', panel, (t) => t.includes('motion-reduce:transition-none')],
  ['dashboard/src/components/Jacket3D.tsx', jacket3d, (t) => t.includes('const EASE = 14;')],
  ['dashboard/src/components/LiveScreen.tsx', live, (t) => t.includes('const EventLog = memo(EventLogBase)')],
  ['dashboard/src/components/CoChart.tsx', coChart, (t) => t.includes('ui-smooth: worked out once per reading')],
  ['dashboard/index.html', indexHtml, (t) => t.includes('theme-color')],
];

const plan = []; let bad = 0;
for (const [rel, fn, done] of edits) {
  const file = P(rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); bad++; continue; }
  const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n'), text = raw.replace(/\r\n/g, '\n');
  if (done(text)) { console.log(`= ${rel}: already patched`); continue; }
  try { const out = fn(text); plan.push({ rel, file, raw, out: crlf ? out.replace(/\n/g, '\r\n') : out }); console.log(`✓ ${rel}: will change`); }
  catch (e) { if (!(e instanceof Miss)) throw e; console.error(`✖ ${rel}: ${e.message}`); bad++; }
}
if (bad) { console.error(`\n✖ ${bad} file(s) do not match what this patch expects. Nothing was written. Send me the file(s) named above.`); process.exit(1); }
if (CHECK) { console.log(`\n--check: ${plan.length} file(s) would change. Nothing was written.`); process.exit(0); }
if (plan.length === 0) { console.log('\nNothing to do: everything is already patched.'); process.exit(0); }

const bakDir = P('.patch-backups', 'ui-smooth');
for (const { rel, file, raw, out } of plan) {
  const b = path.join(bakDir, rel); fs.mkdirSync(path.dirname(b), { recursive: true }); if (!fs.existsSync(b)) fs.writeFileSync(b, raw);
  fs.writeFileSync(file, out);
}
console.log(`\n✓ ${plan.length} file(s) written. Backups: ${path.relative('.', bakDir) || bakDir}`);
console.log('Next: cd dashboard && npx tsc --noEmit && npx vitest run && npm run build   (the host serves dashboard/dist, so rebuild, then hard-refresh the browser)');
