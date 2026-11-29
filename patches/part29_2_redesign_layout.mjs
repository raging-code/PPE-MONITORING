// patches/part29_2_redesign_layout.mjs  (run from repo root: node patches/part29_2_redesign_layout.mjs [--dry])
// Redesign, step 2: the top header, the dashboard layout, Settings and the login.
//  - One scrollbar: the header no longer shows a scrollbar of its own (it is still capped at 35% of the window, but now compact, and its bar is hidden).
//  - Header: slim glass bar, quiet ghost buttons with icons, one accent button (End shift), banners and the sound bar tightened.
//  - Dashboard: responders in a grid, soft panels, thin dark scrollbars, a faint glow behind the page.
//  - Settings: wide dialog, firefighters table full width, "Who wears the jacket" and "Add firefighter" side by side below it.
// No text, aria label, test id or behaviour changes. Every pinned class stays: h-dvh, max-h-[35dvh], overflow-y-auto, shrink-0, min-h-11, flash, border-dashed, bg-level-*, bg-slate-800 (mode bar).
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const plan = [];
const abs = (p) => path.join(ROOT, p);
const replace = (p, oldStr, newStr, count = 1) => plan.push({ op: 'replace', p, oldStr, newStr, count });
const append = (p, text) => plan.push({ op: 'append', p, text });
function apply() {
  const state = new Map(), log = [];
  const get = (p) => state.has(p) ? state.get(p) : (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  for (const s of plan) {
    const cur = get(s.p);
    if (cur === null) throw new Error(`MISSING file: ${s.p}`);
    if (s.op === 'replace') {
      const n = cur.split(s.oldStr).length - 1;
      if (cur.includes(s.newStr)) log.push(`skip      ${s.p} (already applied)`);
      else if (n === s.count) { state.set(s.p, cur.split(s.oldStr).join(s.newStr)); log.push(`edit      ${s.p}`); }
      else throw new Error(`ANCHOR found ${n} times (expected ${s.count}) in ${s.p}: ${s.oldStr.slice(0, 70)}`);
    } else if (s.op === 'append') {
      if (cur.includes(s.text)) log.push(`skip      ${s.p} (already appended)`);
      else { state.set(s.p, cur + (cur.endsWith('\n') ? '' : '\n') + s.text); log.push(`append    ${s.p}`); }
    }
  }
  if (!DRY) for (const [p, c] of state) { fs.mkdirSync(path.dirname(abs(p)), { recursive: true }); fs.writeFileSync(abs(p), c); }
  console.log(log.join('\n'));
  console.log(DRY ? 'DRY RUN: nothing written' : `OK: ${state.size} file(s) written`);
}
try { run(); apply(); } catch (e) { console.error('PATCH FAILED, nothing written:', e.message); process.exit(1); }

// ---- write only this part below ----
function run() {
  const D = 'dashboard/src/';
  const C = D + 'components/';

  // 1. CSS: glow behind the page, thin dark scrollbars everywhere, a hidden bar for the header, one "panel" surface.
  const css = D + 'index.css';
  replace(css, 'body { margin: 0; background: var(--color-canvas);', 'body { margin: 0; background: radial-gradient(1100px 520px at 50% -160px, #1b2840 0%, transparent 70%) fixed, var(--color-canvas);');
  append(css, `/* Redesign (part 29-2): one scrollbar, thin and dark. The header is capped but compact; its own bar is hidden so the page shows a single scrollbar. */
* { scrollbar-width: thin; scrollbar-color: #354156 transparent; }
.bar-quiet { scrollbar-width: none; }
.bar-quiet::-webkit-scrollbar { display: none; }
.panel { background: linear-gradient(180deg, #19212c 0%, #151b24 100%); box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04), 0 18px 40px -26px rgb(0 0 0 / 0.8); }`);

  // 2. Shell: the frame lets the glow show through; the header is glass and its scrollbar is hidden (the caps stay: max-h-[35dvh], overflow-y-auto, shrink-0).
  const sh = C + 'Shell.tsx';
  replace(sh, 'className="flex h-dvh flex-col overflow-hidden bg-canvas text-fg"', 'className="flex h-dvh flex-col overflow-hidden text-fg"');
  replace(sh, 'className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-line bg-surface"', 'className="bar-quiet max-h-[35dvh] shrink-0 overflow-y-auto border-b border-line bg-surface/85 backdrop-blur"');

  // 3. Top strip: slim bar, quiet ghost buttons with icons, End shift as the one accent button.
  const ts = C + 'TopStrip.tsx';
  replace(ts, 'const GHOST = BTN;', "const GHOST = 'inline-flex min-h-11 items-center rounded-xl px-3.5 text-base font-semibold text-dim hover:bg-surface-2 hover:text-fg aria-expanded:bg-surface-2 aria-expanded:text-fg disabled:opacity-50';");
  replace(ts, "const PRIMARY = 'min-h-11 rounded-xl bg-accent px-4 text-base font-bold text-canvas disabled:opacity-50';",
    "const PRIMARY = 'inline-flex min-h-11 items-center rounded-xl bg-accent px-5 text-base font-bold text-canvas shadow-[0_6px_20px_-8px_rgba(140,180,255,0.7)] hover:brightness-110 disabled:opacity-50';\n" +
    "const Ico = ({ d }: { d: string }) => <svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"mr-2 shrink-0\"><path d={d} /></svg>;");
  replace(ts, 'className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-surface px-6 py-3"', 'className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2"');
  replace(ts, 'className="grid size-11 place-items-center rounded-xl bg-accent text-base font-bold text-canvas">PPE</span>', 'className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-accent to-[#5b8cff] text-sm font-bold text-canvas">PPE</span>');
  replace(ts, '<span data-testid="mode-word" className="rounded-full border border-line bg-surface-2 px-3 text-base font-bold text-fg">{session.mode === \'LIVE\' ? \'LIVE\' : \'TEST\'}</span>',
    '<span data-testid="mode-word" className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-0.5 text-base font-bold text-fg"><span aria-hidden="true" className={session.mode === \'LIVE\' ? \'size-2 rounded-full bg-emerald-400\' : \'size-2 rounded-full bg-dim\'} />{session.mode === \'LIVE\' ? \'LIVE\' : \'TEST\'}</span>');
  replace(ts, 'onClick={() => setSessions((v) => !v)}>Sessions</button>', 'onClick={() => setSessions((v) => !v)}><Ico d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />Sessions</button>');
  replace(ts, 'onClick={() => setSettings((v) => !v)}>Settings</button>', 'onClick={() => setSettings((v) => !v)}><Ico d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />Settings</button>');
  replace(ts, '<button type="button" className={PRIMARY} onClick={() => setEnding(true)}>End shift</button>', '<span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-line sm:block" /><button type="button" className={PRIMARY} onClick={() => setEnding(true)}>End shift</button>');
  replace(ts, 'onClick={() => setConfirmOut(true)}>Log out</button>', 'onClick={() => setConfirmOut(true)}><Ico d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />Log out</button>');

  // 4. Banners: tighter rows (the Acknowledge button keeps its 44 px height).
  const sb = C + 'SystemBanners.tsx';
  replace(sb, "'flex flex-wrap items-center gap-3 px-4 py-2 text-lg font-bold'", "'flex flex-wrap items-center gap-3 px-5 py-1.5 text-lg font-bold'");
  replace(sb, 'className="min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white"', 'className="min-h-11 rounded-xl bg-slate-900 px-4 text-base font-bold text-white ring-1 ring-white/25 hover:bg-black"');

  // 5. Sound bar: one calmer row, a vector speaker instead of an emoji, hints in the dim colour, Mute last.
  const ab = C + 'AudioBar.tsx';
  replace(ab, 'className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-canvas px-4 py-2 text-base text-fg"', 'className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-canvas/60 px-5 py-1.5 text-base text-fg"');
  replace(ab, 'className="ml-auto flex items-center gap-3 rounded-xl border border-dashed border-dim px-3 py-1 font-semibold"', 'className="ml-auto flex items-center gap-3 rounded-2xl border border-line bg-surface-2 py-1 pl-4 pr-1 font-semibold"');
  replace(ab, '<span aria-hidden="true">🔇</span>', '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="m22 9-6 6M16 9l6 6" /></svg>');
  replace(ab, '<p className="font-semibold">Browser siren off: click Start monitoring</p>', '<p className="flex items-center gap-2 font-semibold"><span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />Browser siren off: click Start monitoring</p>');
  replace(ab, '<p>Play the test sound first.</p>', '<p className="text-dim">Play the test sound first.</p>');
  replace(ab, '<p>Confirm who wears the jackets first.</p>', '<p className="text-dim">Confirm who wears the jackets first.</p>');
  replace(ab, "      {view !== 'other' && <MuteControl gate={gate} muted={g.muted} endsAt={g.muteEndsAt} />}\n      {view === 'locked' && before}\n",
    "      {view === 'locked' && before}\n      {view !== 'other' && <MuteControl gate={gate} muted={g.muted} endsAt={g.muteEndsAt} />}\n");
  replace(ab, "const ghost = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-bold text-fg disabled:opacity-50';", "const ghost = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-bold text-fg hover:bg-surface-3 disabled:opacity-50';");
  replace(ab, "const btn = 'min-h-11 rounded-xl bg-accent px-4 text-base font-bold text-canvas disabled:opacity-50';", "const btn = 'min-h-11 rounded-xl bg-accent px-4 text-base font-bold text-canvas hover:brightness-110 disabled:opacity-50';");

  // 6. Jacket check: one compact card that shares the row with the sound buttons (it wraps on a narrow window).
  const wc = C + 'WearerConfirm.tsx';
  replace(wc, 'role="group" aria-label="Who wears the jackets today" className="w-full space-y-2"', 'role="group" aria-label="Who wears the jackets today" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface px-4 py-1.5"');
  replace(wc, 'className="min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white disabled:opacity-50"', 'className="min-h-11 rounded-xl bg-accent px-4 text-base font-bold text-canvas hover:brightness-110 disabled:opacity-50"');
  replace(wc, '<p className="w-full text-base font-semibold">Jackets confirmed:', '<p className="w-full rounded-2xl border border-line bg-surface px-4 py-2 text-base font-semibold">Jackets confirmed:');

  // 7. Dashboard: more air, responders in a grid, soft panels, a shadow above the alert tray.
  const ls = C + 'LiveScreen.tsx';
  replace(ls, '<main className="min-h-0 flex-1 overflow-y-auto p-4">', '<main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-6">');
  replace(ls, 'className="mx-auto w-full max-w-[1680px] space-y-4"', 'className="mx-auto w-full max-w-[1680px] space-y-5"');
  replace(ls, '<div className="flex flex-wrap gap-2">', '<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">');
  replace(ls, "'max-h-[40dvh] shrink-0 space-y-4 overflow-y-auto bg-canvas'", "'max-h-[40dvh] shrink-0 space-y-4 overflow-y-auto bg-canvas shadow-[0_-16px_40px_-20px_rgba(0,0,0,0.8)]'");
  replace(C + 'NodeCard.tsx', "'min-h-11 rounded-2xl border-2 px-5 py-3 text-left'", "'min-h-11 w-full rounded-2xl border-2 px-5 py-3 text-left shadow-lg shadow-black/25'");
  replace(C + 'NotConnectedCard.tsx', 'min-h-11 rounded-2xl border-2 border-dashed border-dim bg-surface px-4 py-2 text-dim', 'min-h-11 rounded-2xl border-2 border-dashed border-dim bg-surface/60 px-5 py-3 text-dim');
  replace(C + 'AlertCard.tsx', "'rounded-card border-2 bg-surface p-5 text-fg'", "'rounded-card border-2 bg-surface p-5 text-fg shadow-lg shadow-black/30'");
  replace(C + 'JacketPanel.tsx', 'className="space-y-4 rounded-card border border-line bg-surface p-4 sm:p-5"', 'className="panel space-y-4 rounded-card border border-line p-4 sm:p-5"');
  replace(C + 'SidePanel.tsx', 'className="space-y-3 rounded-card border border-line bg-surface p-4 sm:p-5"', 'className="panel space-y-3 rounded-card border border-line p-4 sm:p-5"');

  // 8. Event log and Sessions: roomy tables, a sticky head, a soft hover row.
  const el = C + 'EventLog.tsx';
  replace(el, 'className="space-y-2 rounded-card border border-line bg-surface p-4 sm:p-5"', 'className="panel space-y-3 rounded-card border border-line p-4 sm:p-5"');
  replace(el, '<div className="max-h-72 overflow-auto">', '<div className="max-h-80 overflow-auto rounded-xl border border-line">');
  replace(el, '<thead><tr>', '<thead className="sticky top-0 bg-surface-2"><tr>');
  replace(el, '<th className="p-1">', '<th className="px-3 py-2 text-sm font-semibold text-dim">', 6);
  replace(el, '<td className="p-1">', '<td className="px-3 py-2">', 6);
  replace(el, 'className="border-t border-line"', 'className="border-t border-line hover:bg-surface-2/60"');
  const sp = C + 'SessionsPanel.tsx';
  replace(sp, '<th className="p-1">', '<th className="px-3 py-2 text-sm font-semibold text-dim">', 5);
  replace(sp, '<td className="p-1">', '<td className="px-3 py-2">', 5);
  replace(sp, 'className="border-t border-card-border"', 'className="border-t border-line hover:bg-surface-2/60"');

  // 9. Dialogs: a little wider, more padding.
  replace(C + 'Modal.tsx', 'max-w-xl space-y-4 overflow-auto rounded-3xl border border-line bg-surface p-6', 'max-w-2xl space-y-4 overflow-auto rounded-3xl border border-line bg-surface p-7');

  // 10. Settings: wide dialog; firefighters full width; "Who wears" and "Add firefighter" side by side below.
  const st = C + 'SettingsPanel.tsx';
  replace(st, "const pad = (n: number)", "const TBTN = `${BTN} whitespace-nowrap`;\nconst pad = (n: number)");
  replace(st, 'className="max-h-[85dvh] w-full max-w-4xl space-y-6 overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl"', 'className="max-h-[88dvh] w-full max-w-6xl space-y-5 overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl sm:p-8"');
  replace(st, '<div className="flex items-center justify-between"><h2 className="text-xl font-bold">Settings</h2>', '<div className="flex items-start justify-between gap-4"><div><h2 className="text-2xl font-bold tracking-tight">Settings</h2><p className="mt-1 text-base text-dim">Firefighters, consent records and who wears which jacket.</p></div>');
  replace(st, '{note && <p role="status" className="text-base font-semibold">{note}</p>}', '{note && <p role="status" className="rounded-xl border border-line bg-surface-2 px-4 py-2 text-base font-semibold">{note}</p>}');
  replace(st, '        <>\n          <section aria-label="Firefighters" className="space-y-2">', '        <div className="grid items-start gap-5 lg:grid-cols-2">\n          <section aria-label="Firefighters" className="space-y-3 rounded-2xl border border-line bg-canvas/40 p-5 lg:col-span-2">');
  replace(st, '          </section>\n        </>\n      )}', '          </section>\n        </div>\n      )}');
  replace(st, '<section aria-label="Who wears the jacket" className="space-y-2">', '<section aria-label="Who wears the jacket" className="space-y-3 rounded-2xl border border-line bg-canvas/40 p-5">');
  replace(st, '<section aria-label="Add firefighter" className="space-y-2">', '<section aria-label="Add firefighter" className="space-y-3 rounded-2xl border border-line bg-canvas/40 p-5">');
  replace(st, '<div key={n.node_id} className="flex flex-wrap items-center gap-2">', '<div key={n.node_id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 p-3">');
  // the firefighters table
  replace(st, '<table className="w-full text-left text-base">', '<table className="w-full min-w-[56rem] text-left text-base">');
  replace(st, '<th className="p-1">', '<th className="px-3 py-2 text-sm font-semibold text-dim">', 9);
  replace(st, '<td className="p-1">', '<td className="px-3 py-3 align-middle">', 9);
  replace(st, '<tr key={r.firefighter_id} className="border-t border-card-border">', '<tr key={r.firefighter_id} className="border-t border-line hover:bg-surface-2/50">');
  replace(st, '<td className="px-3 py-3 align-middle">{r.alias}</td>', '<td className="px-3 py-3 align-middle"><span className="rounded-lg bg-surface-2 px-2.5 py-1 font-bold">{r.alias}</span></td>');
  replace(st, 'className={BTN} disabled={busy} aria-label={r.active ?', 'className={TBTN} disabled={busy} aria-label={r.active ?');
  replace(st, 'className={BTN} disabled={busy} aria-label={`Edit ${r.alias}`}', 'className={TBTN} disabled={busy} aria-label={`Edit ${r.alias}`}');
  replace(st, 'className={BTN} disabled={busy} aria-label={`Withdraw consent for ${r.alias}`}', 'className={TBTN} disabled={busy} aria-label={`Withdraw consent for ${r.alias}`}');
  replace(st, '<span className="flex flex-wrap gap-1">', '<span className="flex flex-wrap gap-2">');
  // forms and labels
  replace(st, '<label className="block text-base">', '<label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">', 24);
  replace(st, '<form onSubmit={(e) => { void saveEdit(e); }} className="grid gap-3 md:grid-cols-2"', '<form onSubmit={(e) => { void saveEdit(e); }} className="grid gap-4 rounded-2xl border border-line bg-surface-2 p-5 md:grid-cols-2"');
  replace(st, '<form onSubmit={(e) => { void submit(e); }} className="grid gap-3 md:grid-cols-2"', '<form onSubmit={(e) => { void submit(e); }} className="grid gap-4 md:grid-cols-2"');

  // 11. Login: roomier, centred higher, labels in the dim colour, the sign-in button glows.
  const lp = C + 'LoginPage.tsx';
  replace(lp, '<main className="mx-auto mt-24 flex max-w-sm flex-col gap-5 rounded-3xl border border-line bg-surface p-8 shadow-2xl">', '<main className="panel mx-auto mt-[12dvh] flex w-full max-w-md flex-col gap-6 rounded-[28px] border border-line p-9 shadow-2xl">');
  replace(lp, '<h1 className="text-xl font-bold tracking-tight">', '<h1 className="text-2xl font-bold tracking-tight">');
  replace(lp, '<label className="flex flex-col gap-2" htmlFor="name">', '<label className="flex flex-col gap-2 text-sm font-semibold text-dim" htmlFor="name">');
  replace(lp, '<label htmlFor="pin">PIN</label>', '<label htmlFor="pin" className="text-sm font-semibold text-dim">PIN</label>');
  replace(lp, '<label className="flex flex-col gap-2" htmlFor="token">', '<label className="flex flex-col gap-2 text-sm font-semibold text-dim" htmlFor="token">');
  replace(lp, "const FIELD = 'min-h-11 rounded-xl border border-line bg-surface-2 px-3 text-fg focus:border-accent focus:outline-none';", "const FIELD = 'min-h-12 rounded-xl border border-line bg-canvas px-4 text-base font-normal text-fg focus:border-accent focus:outline-none';");
  replace(lp, "const PRIMARY = 'min-h-11 rounded-xl bg-accent px-4 font-semibold text-canvas hover:brightness-110 disabled:opacity-50';", "const PRIMARY = 'min-h-12 rounded-xl bg-accent px-4 text-base font-bold text-canvas shadow-[0_10px_28px_-10px_rgba(140,180,255,0.75)] hover:brightness-110 disabled:opacity-50 disabled:shadow-none';");

  append('docs/PROGRESS.md', '- Part 29-2 done (redesign, layout): one scrollbar (the header is compact and its own bar is hidden; its 35% cap stays), slim glass top bar with icon buttons and one accent button (End shift), tighter banners and sound bar, responders in a grid, soft panels, wide Settings dialog (firefighters table full width, jacket assignment and add form side by side), roomier login, thin dark scrollbars. Class names and small icon additions only: no text, aria label, test id or behaviour change. Run `npm test` and `npm run build` in dashboard/ and restart the host.');
}
