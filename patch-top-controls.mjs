// patch-top-controls.mjs
// Moves Start monitoring and the jacket choices to the top right, and stops the top bar from growing and shrinking.
//
//  A. Top right (TopStrip.tsx, AudioBar.tsx, Shell.tsx)
//     - The top-right group is now:  Start monitoring | jacket dropdowns + Confirm | Mute alarms | Sessions | Settings | End shift | Log out.
//     - AudioBar has a `part` prop: 'controls' (Start monitoring / Siren ON, and the jacket check) goes in the top right;
//       'notices' (screen may sleep, errors, "dashboard was hidden") is a row under the header that only exists while there is a notice;
//       'all' (the default) is the old bar, still used by the red NO LIVE DATA screen.
//  B. Mute no longer expands the top bar (MuteControl.tsx)
//     - "Mute alarms" opens a small floating question under the button (Yes, mute / Cancel; Escape or a click outside cancels).
//  C. Changing the jacket wearers no longer expands the top bar (WearerConfirm.tsx)
//     - First time (nothing confirmed yet): the dropdowns and the Confirm button sit inline in the top right, as asked.
//     - After Confirm: one small chip "Jackets confirmed: ..." with a Change button. Change opens the dropdowns in a floating panel under the chip
//       (each dropdown has its jacket name beside it there), with Confirm and Cancel. Cancel, Escape or a click outside puts the old confirmation back,
//       unless someone else changed the wearers meanwhile (then it asks again, as before).
//  D. index.css: a small "drop" animation for the floating panels (off when the system asks for reduced motion).
//  E. Tests: the ones that expected the old expanding behaviour are updated, and new ones check the controls are in the top strip and the panels float.
//
// Not changed: the host, the data flow, the siren logic, the mute rules (still 15 minutes, still mutes the host too), the confirmation rules.
//
// Usage: put this file in the repo root (PPE-MONITORING-main/, next to dashboard/) and run
//     node patch-top-controls.mjs --check     (report only, writes nothing)
//     node patch-top-controls.mjs             (apply)
// Safe to run twice. Nothing is written unless every file matches what the patch expects. CRLF is kept.
// Backups of every changed file go to .patch-backups/top-controls/ (delete that folder when you are happy).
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
// Replace everything from `marker` (must occur once) to the end of the file by `tail`.
const repTail = (s, marker, tail, what) => {
  const n = s.split(marker).length - 1;
  if (n !== 1) throw new Miss(`${what ?? marker.slice(0, 70)}: expected 1 marker, found ${n}`);
  return s.slice(0, s.indexOf(marker)) + tail;
};
const chain = (...fns) => (s) => fns.reduce((t, f) => f(t), s);

/* ------------------------------------------------------------ B. MuteControl */
const muteTail = `  if (asking) {
    // A floating question under the button: it does not push the top bar around. Escape or a click outside cancels it.
    return (
      <span ref={box} className="relative inline-flex">
        <button type="button" className={GHOST} aria-haspopup="dialog" aria-expanded="true" onClick={() => setAsking(false)}>Mute alarms</button>
        <div role="group" aria-label="Confirm mute" className="drop absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-4 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)]">
          <p className="m-0 text-lg font-bold">Mute all alarms?</p>
          <p className="mb-4 mt-1 text-base text-muted">The host and this page go quiet for up to 15 minutes.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={GHOST} autoFocus onClick={() => setAsking(false)}>Cancel</button>
            <button type="button" className={SOLID} onClick={() => { gate.mute(); setAsking(false); }}>Yes, mute</button>
          </div>
        </div>
      </span>
    );
  }
  return <button type="button" className={GHOST} aria-haspopup="dialog" aria-expanded="false" onClick={() => setAsking(true)}>Mute alarms</button>;
}
`;
const mute = chain(
  (s) => rep(s, `import { useEffect, useState } from 'react';`, `import { useEffect, useRef, useState } from 'react';`, 'MuteControl: import'),
  (s) => rep(s,
`  const [asking, setAsking] = useState(false), [now, setNow] = useState(() => Date.now());
`,
`  const [asking, setAsking] = useState(false), [now, setNow] = useState(() => Date.now());
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => { // top-controls: the floating question closes on Escape or a click outside it
    if (!asking) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setAsking(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAsking(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [asking]);
`, 'MuteControl: state'),
  (s) => repTail(s, `  if (asking) {\n`, muteTail, 'MuteControl: asking block'),
);

/* --------------------------------------------------------- C. WearerConfirm */
const wearerTail = `  const ids = nodes.map((n) => n.node_id), mine = (n: number) => people.find((p) => p.node_id === n)?.firefighter_id;
  const chosen = (n: number) => pick[n] ?? (mine(n) === undefined ? '' : String(mine(n)));
  const confirm = async () => {
    const plan = planConfirm(ids, people, pick);
    if (plan === null) { setMsg('One firefighter cannot wear two jackets.'); return; }
    setBusy(true); setMsg(null);
    for (const c of plan) {
      const r = await postAssign(api, c.node_id, c.firefighter_id);
      if (r.kind !== 'ok') { setMsg(assignMessage(r)); setBusy(false); const l = await getFirefighters(api); if (l.kind === 'ok') setWearers(l.body); return; }
    }
    const l = await getFirefighters(api); setBusy(false);
    if (l.kind !== 'ok') { setMsg('The host did not answer. Nothing was confirmed. Try again.'); return; }
    setWearers(l.body); setPick({}); setChanging(false); confirmWearers();
  };
  // One dropdown per jacket. In the floating panel each one carries its jacket name; inline in the top bar it stays bare (the name is the tooltip and the accessible name).
  const dropdowns = (named: boolean) => nodes.map((n) => (
    <label key={n.node_id} className="flex items-center gap-2">
      {named && <span className="text-base font-semibold">{n.alias}</span>}
      <select title={n.alias} aria-label={'Firefighter for ' + n.alias} className={SEL} value={chosen(n.node_id)} disabled={busy} onChange={(e) => setPick((p) => ({ ...p, [n.node_id]: e.target.value }))}>
        <option value="">Nobody</option>
        {optionsFor(n.node_id, ids, people, pick).map((p) => <option key={p.firefighter_id} value={String(p.firefighter_id)}>{p.alias}</option>)}
      </select>
    </label>
  ));
  const confirmBtn = <button type="button" className={SOLID} disabled={busy} onClick={() => { void confirm(); }}>Confirm who wears the jackets</button>;
  // Nothing confirmed yet (first time, or a new shift): the choices sit inline in the top right.
  if (blocked && !changing) {
    return (
      <div role="group" aria-label="Who wears the jackets today" className="enter flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-0.5">
        {dropdowns(false)}
        {confirmBtn}
        {msg && <p role="alert" className="m-0 basis-full text-base">{msg}</p>}
      </div>
    );
  }
  // Confirmed: one small chip that never changes size. Change opens the choices in a floating panel under it, so the top bar does not move.
  const summary = 'Jackets confirmed: ' + nodes.map((n) => n.alias + ' ' + (people.find((p) => p.node_id === n.node_id)?.alias ?? 'nobody')).join(', ');
  return (
    <div ref={box} className="relative inline-flex">
      <div className={'flex items-center gap-2 rounded-xl border border-line bg-surface py-0.5 pl-3 pr-0.5 text-base font-semibold ' + (changing ? 'opacity-60' : '')}>
        <span className="max-w-[22rem] truncate" title={summary}>{summary}</span>
        <button type="button" className="min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3" aria-haspopup="dialog" aria-expanded={changing} onClick={() => (changing ? closeChange(true) : openChange())}>Change</button>
      </div>
      {changing && (
        <div role="group" aria-label="Who wears the jackets today" className="drop absolute right-0 top-full z-50 mt-2 w-max max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-4 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)]">
          <p className="m-0 mb-3 text-lg font-bold">Change who wears the jackets</p>
          <div className="flex flex-col gap-2">{dropdowns(true)}</div>
          {msg && <p role="alert" className="mb-0 mt-3 text-base">{msg}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3 disabled:opacity-50" disabled={busy} onClick={() => closeChange(true)}>Cancel</button>
            {confirmBtn}
          </div>
        </div>
      )}
    </div>
  );
}
`;
const wearer = chain(
  (s) => rep(s, `import { useState } from 'react';`, `import { useEffect, useRef, useState } from 'react';`, 'WearerConfirm: react import'),
  (s) => rep(s, `import { confirmWearers, optionsFor, planConfirm, setWearers, startBlocked, unconfirmWearers, useWearers } from '../store/wearers.ts';`,
    `import { confirmWearers, optionsFor, planConfirm, setWearers, sigOf, startBlocked, unconfirmWearers, useWearers } from '../store/wearers.ts';`, 'WearerConfirm: store import'),
  (s) => rep(s, `const SEL = 'min-h-11 rounded-lg border border-line bg-surface-2 px-2 text-base text-fg';\n`,
    `const SEL = 'min-h-11 rounded-lg border border-line bg-surface-2 px-2 text-base text-fg';\nconst SOLID = 'min-h-11 rounded-xl bg-accent px-4 text-base font-bold text-canvas hover:brightness-110 disabled:opacity-50';\n`, 'WearerConfirm: SOLID'),
  (s) => rep(s,
`  const [pick, setPick] = useState<Record<number, string>>({}), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  if (people === null) return null;
  const nodes = roster.filter((r) => r.active);
  if (people.length === 0) return <p className="w-full text-base">No firefighters are set up, so the readings are not linked to a person. Add one in Settings.</p>;
`,
`  const [pick, setPick] = useState<Record<number, string>>({}), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  // top-controls: "Change" opens the choices in a floating panel. sigOpen is who wore what when it opened, so Cancel can put the old confirmation back
  // (only if nobody else changed the wearers meanwhile: then the check stays open and asks again, as before).
  const [changing, setChanging] = useState(false), box = useRef<HTMLDivElement>(null), sigOpen = useRef<string | null>(null);
  const openChange = () => { sigOpen.current = people === null ? null : sigOf(people); setChanging(true); unconfirmWearers(); };
  const closeChange = (restore: boolean) => {
    if (busy) return;
    setChanging(false); setPick({}); setMsg(null);
    if (restore && people !== null && sigOpen.current !== null && sigOpen.current === sigOf(people)) confirmWearers();
  };
  useEffect(() => { // Escape or a click outside the chip and its panel closes it
    if (!changing) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) closeChange(true); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeChange(true); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  });
  if (people === null) return null;
  const nodes = roster.filter((r) => r.active);
  if (people.length === 0) return <p className="m-0 max-w-sm text-sm text-muted">No firefighters are set up, so the readings are not linked to a person. Add one in Settings.</p>;
`, 'WearerConfirm: state'),
  (s) => repTail(s, `  if (!blocked) {\n`, wearerTail, 'WearerConfirm: render'),
);

/* ------------------------------------------------------------ A. AudioBar */
const audioTail = `export default function AudioBar({ gate, before, startBlocked, showMute = true, part = 'all' }: { gate: Gate; before?: ReactNode; startBlocked?: boolean; showMute?: boolean; part?: 'all' | 'controls' | 'notices' }) {
  const g = useStore(gate.store), view = sirenView(g), monitoring = useLive((s) => s.monitoringActive); // monitoring: the host is already monitoring (this page was reloaded, or opened on a second screen)
  useEffect(() => { if (part === 'notices') return; void gate.syncMute(); const h = setInterval(() => { void gate.syncMute(); }, SYNC_MS); return () => clearInterval(h); }, [gate, part]);
  // top-controls: part 'controls' is the state button and the jacket check (top right of the header); 'notices' is the row of messages, which exists only while there is one; 'all' is the old bar (NO LIVE DATA screen).
  const state = (
    <>
      {view === 'locked' && monitoring && <button type="button" className={btn} onClick={() => void gate.startMonitoring()}>SIREN OFF: click to enable</button>}
      {view === 'locked' && !monitoring && <button type="button" className={btn} disabled={!!startBlocked} onClick={() => void gate.startMonitoring()}>Start monitoring</button>}
      {view === 'on' && <p className="m-0 flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 font-semibold"><span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-400" />Siren ON</p>}
      {view === 'off' && <button type="button" className={btn} onClick={() => void gate.enable()}>SIREN OFF: click to enable</button>}
      {view === 'other' && <p className="m-0 font-semibold">Sound in another tab</p>}
      {view === 'locked' && !monitoring && before}
    </>
  );
  const notices = (
    <>
      {g.started && g.wakeLost && <p className="m-0 font-semibold">Screen may sleep</p>}
      {g.msg && <p role="alert" className="m-0">{g.msg}</p>}
      {g.muteMsg && <p role="alert" className="m-0 font-semibold">{g.muteMsg}</p>}
      {g.hiddenReturn && (
        <p role="alert" className="m-0 flex items-center gap-3 font-semibold">
          Dashboard was hidden: alarms may have been delayed
          <button type="button" className={btn} onClick={() => gate.dismissHidden()}>Dismiss</button>
        </p>
      )}
    </>
  );
  const hasNotices = Boolean((g.started && g.wakeLost) || g.msg || g.muteMsg || g.hiddenReturn);
  if (part === 'controls') return <div role="group" aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center justify-end gap-2 text-lg text-fg">{state}</div>;
  if (part === 'notices') return hasNotices ? <section aria-label="Sound notices" data-testid="audio-notices" className="enter flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-canvas/60 px-5 py-2 text-lg text-fg">{notices}</section> : null;
  return (
    <section aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-canvas/60 px-5 py-2 text-lg text-fg">
      {state}
      {showMute && <span className="ml-auto"><MuteControl gate={gate} /></span>}
      {notices}
    </section>
  );
}
`;
const audioBar = (s) => repTail(s, `export default function AudioBar(`, audioTail, 'AudioBar: component');

/* ------------------------------------------------------------- TopStrip */
const topStrip = chain(
  (s) => rep(s, `export default function TopStrip({ fetchFn, onLogout, mute, children }: { fetchFn?: typeof fetch; onLogout?: () => Promise<void>; mute?: ReactNode; children?: ReactNode }) {`,
    `// controls (top-controls): Start monitoring (or Siren ON) and the jacket check, the first items of the top-right group.\nexport default function TopStrip({ fetchFn, onLogout, mute, controls, children }: { fetchFn?: typeof fetch; onLogout?: () => Promise<void>; mute?: ReactNode; controls?: ReactNode; children?: ReactNode }) {`, 'TopStrip: signature'),
  (s) => rep(s, `        <span className="flex flex-wrap items-center gap-2">\n          {mute}`, `        <span className="ml-auto flex flex-wrap items-center justify-end gap-2">\n          {controls}\n          {mute}`, 'TopStrip: right group'),
);

/* ---------------------------------------------------------------- Shell */
const shell = chain(
  (s) => rep(s,
    `  const barTop = gate ? <AudioBar gate={gate} before={<WearerConfirm api={defaultApi(fetchFn)} />} startBlocked={blocked} showMute={false} /> : null;`,
    `  const barControls = gate ? <AudioBar gate={gate} part="controls" before={<WearerConfirm api={defaultApi(fetchFn)} />} startBlocked={blocked} /> : null; // top right of the header, left of Mute\n  const barNotices = gate ? <AudioBar gate={gate} part="notices" /> : null; // a row under the header, only while there is a message`,
    'Shell: barTop'),
  (s) => rep(s, `<header data-testid="top" className="border-b border-line bg-surface/85 backdrop-blur">`, `<header data-testid="top" className="relative z-30 border-b border-line bg-surface/85 backdrop-blur">`, 'Shell: header'),
  (s) => rep(s, `mute={gate ? <MuteControl gate={gate} /> : undefined}><ModeBar /><ReplayBar />{barTop}</TopStrip>`, `mute={gate ? <MuteControl gate={gate} /> : undefined} controls={barControls}><ModeBar /><ReplayBar />{barNotices}</TopStrip>`, 'Shell: TopStrip'),
);

/* ------------------------------------------------------------------ css */
const css = chain(
  (s) => rep(s, `.pop { animation: pop-in 0.22s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }\n`,
    `.pop { animation: pop-in 0.22s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }\n/* top-controls: the floating questions under the top-bar buttons grow out of the button */\n@keyframes drop-in { from { opacity: 0; transform: translateY(-6px) scale(0.97); } to { opacity: 1; transform: none; } }\n.drop { transform-origin: top right; animation: drop-in 0.18s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }\n`, 'css: drop'),
  (s) => rep(s, `  .enter, .enter-fade, .pop { animation: none; }`, `  .enter, .enter-fade, .pop, .drop { animation: none; }`, 'css: reduced motion'),
);

/* ---------------------------------------------------------------- tests */
const tNewShift = chain(
  (s) => rep(s,
    `    expect(screen.queryByText(/Jackets confirmed/)).toBeNull(); expect(screen.getByRole('group', { name: 'Who wears the jackets today' })).toBeTruthy(); expect(startBtn().disabled).toBe(true);
  });
});
`,
    `    // top-controls: the choices open in a floating panel under the chip (the bar does not grow); Escape puts the old confirmation back
    const panel = screen.getByRole('group', { name: 'Who wears the jackets today' }); expect(panel.className).toContain('absolute'); expect(startBtn().disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Who wears the jackets today' })).toBeNull(); expect(screen.queryByText(/Jackets confirmed/)).not.toBeNull(); expect(startBtn().disabled).toBe(false);
  });
});

describe('Start monitoring and the jacket check are in the top right', () => {
  it('both sit in the top strip beside Mute alarms, and the first confirmation is inline (not floating)', () => {
    const h = host([ROW(1, null)]); live(false); setWearers([ROW(1, null)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    const nav = screen.getByRole('navigation', { name: 'Session' }), group = screen.getByRole('group', { name: 'Who wears the jackets today' });
    expect(nav.contains(startBtn())).toBe(true); expect(nav.contains(group)).toBe(true); expect(nav.contains(screen.getByRole('button', { name: 'Mute alarms' }))).toBe(true);
    expect(group.className).not.toContain('absolute'); expect(screen.getByTestId('audio-bar').contains(startBtn())).toBe(true);
  });
  it('there is no row under the header while there is no message', () => {
    const h = host([]); live(false); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    expect(screen.queryByTestId('audio-notices')).toBeNull();
  });
});
`, 'new_shift_ui: Change test'),
  (s) => rep(s,
    `expect(screen.getByRole('group', { name: 'Confirm mute' }).textContent).toContain('Mute all alarms?');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' })); });`,
    `expect(screen.getByRole('group', { name: 'Confirm mute' }).textContent).toContain('Mute all alarms?');
    expect(screen.getByRole('group', { name: 'Confirm mute' }).className).toContain('absolute'); expect(screen.getByRole('button', { name: 'Mute alarms' })).toBeTruthy(); // floats under the button: the top bar does not grow
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' })); });`, 'new_shift_ui: mute test'),
);

const edits = [
  ['dashboard/src/components/MuteControl.tsx', mute, (t) => t.includes('top-controls: the floating question')],
  ['dashboard/src/components/WearerConfirm.tsx', wearer, (t) => t.includes('const openChange = ')],
  ['dashboard/src/components/AudioBar.tsx', audioBar, (t) => t.includes(`part = 'all'`)],
  ['dashboard/src/components/TopStrip.tsx', topStrip, (t) => t.includes('controls?: ReactNode')],
  ['dashboard/src/components/Shell.tsx', shell, (t) => t.includes('const barControls')],
  ['dashboard/src/index.css', css, (t) => t.includes('@keyframes drop-in')],
  ['dashboard/tests/new_shift_ui.test.tsx', tNewShift, (t) => t.includes('Start monitoring and the jacket check are in the top right')],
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

const bakDir = P('.patch-backups', 'top-controls');
for (const { rel, file, raw, out } of plan) {
  const b = path.join(bakDir, rel); fs.mkdirSync(path.dirname(b), { recursive: true }); if (!fs.existsSync(b)) fs.writeFileSync(b, raw);
  fs.writeFileSync(file, out);
}
console.log(`\n✓ ${plan.length} file(s) written. Backups: ${path.relative('.', bakDir) || bakDir}`);
console.log('Next: cd dashboard && npx tsc --noEmit && npx vitest run && npm run build   (the host serves dashboard/dist, so rebuild, then hard-refresh the browser)');
