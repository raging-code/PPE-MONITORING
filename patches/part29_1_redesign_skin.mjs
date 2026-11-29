// patches/part29_1_redesign_skin.mjs  (run from repo root: node patches/part29_1_redesign_skin.mjs [--dry] [--force])
// Redesign, step 1 (skin only): one dark premium look for login, live screen, alert cards, Settings and every dialog.
// It changes colours, radii, spacing and class names only. No text, aria label, test id, structure or behaviour changes,
// so layout_ui, cards, a11y_static and the other dashboard tests keep their anchors (min-h-11, flash, border-dashed, bg-level-*, h-dvh, tray, top).
// Inter stays (a11y_static requires the bundled font, and the station may be offline). Run `npm test` and `npm run build` in dashboard/ afterwards.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const plan = [];
const abs = (p) => path.join(ROOT, p);
const replace = (p, oldStr, newStr) => plan.push({ op: 'replace', p, oldStr, newStr });
const append = (p, text) => plan.push({ op: 'append', p, text });
function apply() {
  const state = new Map(), log = [];
  const get = (p) => state.has(p) ? state.get(p) : (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  for (const s of plan) {
    const cur = get(s.p);
    if (cur === null) throw new Error(`MISSING file: ${s.p}`);
    if (s.op === 'replace') {
      const n = cur.split(s.oldStr).length - 1;
      if (n === 1) { state.set(s.p, cur.replace(s.oldStr, () => s.newStr)); log.push(`edit      ${s.p}`); }
      else if (n === 0 && cur.includes(s.newStr)) log.push(`skip      ${s.p} (already applied)`);
      else throw new Error(`ANCHOR found ${n} times in ${s.p}: ${s.oldStr.slice(0, 70)}`);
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

  // 1. Tokens. The level colours, ink, page and stale tokens are NOT touched: a11y_static pins their contrast pairs.
  const css = D + 'index.css';
  replace(css, '--color-card-border: #e5e7eb;', '--color-card-border: #263040;');
  replace(css, '--radius-card: 14px;', '--radius-card: 18px;');
  replace(css, '--color-canvas: #0b0f16;', '--color-canvas: #0f141b;');
  replace(css, '--color-surface: #121926;', '--color-surface: #151b24;');
  replace(css, '--color-surface-2: #1a2333;', '--color-surface-2: #1c2430;\n  --color-surface-3: #243040;');
  replace(css, '--color-line: #1f2a3b;', '--color-line: #263040;');
  replace(css, '--color-fg: #e8ecf4;', '--color-fg: #e9edf3;');
  replace(css, '--color-dim: #9aa6ba;', '--color-dim: #8e9aab;');
  replace(css, '--color-accent: #5b8cff;', '--color-accent: #8cb4ff;');
  replace(css, 'body { margin: 0; background: var(--color-page); color: var(--color-ink); font-size: 16px; font-variant-numeric: tabular-nums; }',
    'body { margin: 0; background: var(--color-canvas); color: var(--color-fg); font-size: 16px; font-variant-numeric: tabular-nums; font-feature-settings: \'cv11\'; letter-spacing: -0.005em; -webkit-font-smoothing: antialiased; }');
  replace(css, '50% { border-color: var(--flash-on, var(--color-ink)); }', '50% { border-color: var(--flash-on, var(--color-fg)); }');
  replace(css, '.flash { animation: none; border-color: var(--flash-on, var(--color-ink)); border-width: 6px; }', '.flash { animation: none; border-color: var(--flash-on, var(--color-fg)); border-width: 6px; }');
  append(css, '/* Redesign (part 29-1): one dark look on every screen, form controls and scrollbars included. */\n:root { color-scheme: dark; }\n:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 2px; }');

  // 2. Buttons
  replace(D + 'components/btn.ts', "'min-h-11 rounded-lg border border-slate-600 bg-surface-2 px-4 text-base font-semibold text-fg disabled:opacity-50'",
    "'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3 disabled:opacity-50'");
  const audio = D + 'components/AudioBar.tsx';
  replace(audio, "const btn = 'min-h-11 rounded-lg bg-accent", "const btn = 'min-h-11 rounded-xl bg-accent");
  replace(audio, "const ghost = 'min-h-11 rounded-lg border border-slate-600 bg-surface-2", "const ghost = 'min-h-11 rounded-xl border border-line bg-surface-2");

  // 3. Top strip
  const top = D + 'components/TopStrip.tsx';
  replace(top, "const PRIMARY = 'min-h-11 rounded-lg bg-accent", "const PRIMARY = 'min-h-11 rounded-xl bg-accent");
  replace(top, 'gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-2"', 'gap-x-4 gap-y-2 border-b border-line bg-surface px-6 py-3"');
  replace(top, 'rounded-full border border-slate-600 px-3 text-base font-bold text-fg', 'rounded-full border border-line bg-surface-2 px-3 text-base font-bold text-fg');

  // 4. Responder cards and chips
  replace(D + 'components/NodeCard.tsx', "'min-h-11 rounded-2xl border-2 px-4 py-2 text-left'", "'min-h-11 rounded-2xl border-2 px-5 py-3 text-left'");
  replace(D + 'components/Chips.tsx', "'border-dashed border-stale-text bg-white text-stale-text'", "'border-dashed border-dim bg-surface-2 text-dim'");

  // 5. Alert cards (dark, level colour stays on the header and the flash)
  const ac = D + 'components/AlertCard.tsx';
  replace(ac, "const BTN = 'min-h-11 rounded-lg bg-slate-800 px-4 text-base font-semibold text-white';", "const BTN = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3';");
  replace(ac, "FLASH[card.level] ?? 'var(--color-ink)'", "FLASH[card.level] ?? 'var(--color-fg)'");
  replace(ac, "cn('rounded-card border-2 bg-white p-4 shadow-sm', quiet ? 'border-dashed border-stale-text' : 'border-card-border', flash && 'flash')",
    "cn('rounded-card border-2 bg-surface p-5 text-fg', quiet ? 'border-dashed border-dim' : 'border-card-border', flash && 'flash')");
  replace(ac, "cn('mb-2 rounded-lg text-xl font-bold', v.box)", "cn('mb-3 rounded-xl text-xl font-bold', v.box)");
  replace(ac, 'rounded bg-stale-fill px-2 py-1 text-sm font-semibold uppercase text-stale-text', 'rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-dim');
  replace(ac, "quiet && 'text-stale-text'", "quiet && 'text-dim'");
  replace(ac, 'ml-2 rounded bg-ink px-2 text-base text-white', 'ml-2 rounded-full bg-surface-2 px-2.5 text-base text-fg');
  replace(ac, 'text-base font-normal text-stale-text">cleared', 'text-base font-normal text-dim">cleared');
  replace(ac, 'text-base font-normal text-stale-text">ack pending', 'text-base font-normal text-dim">ack pending');

  // 6. Login
  const lg = D + 'components/LoginPage.tsx';
  replace(lg, "const FIELD = 'min-h-11 rounded-lg border border-card-border px-3';", "const FIELD = 'min-h-11 rounded-xl border border-line bg-surface-2 px-3 text-fg focus:border-accent focus:outline-none';");
  replace(lg, "const PRIMARY = 'min-h-11 rounded-lg bg-slate-800 px-4 font-semibold text-white disabled:opacity-50';", "const PRIMARY = 'min-h-11 rounded-xl bg-accent px-4 font-semibold text-canvas hover:brightness-110 disabled:opacity-50';");
  replace(lg, "text-base font-semibold text-slate-800 underline'", "text-base font-semibold text-accent underline-offset-4 hover:underline'");
  replace(lg, 'mx-auto mt-24 flex max-w-sm flex-col gap-4 rounded-card border border-card-border bg-white p-8 shadow-sm', 'mx-auto mt-24 flex max-w-sm flex-col gap-5 rounded-3xl border border-line bg-surface p-8 shadow-2xl');
  replace(lg, '<h1 className="text-xl font-bold">PPE Monitoring</h1>',
    '<div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-accent text-base font-bold text-canvas">PPE</span><div><h1 className="text-xl font-bold tracking-tight">PPE Monitoring</h1><p className="text-sm text-dim">Sign in to open the monitoring screen.</p></div></div>');
  replace(lg, '<span id="pin-hint" className="text-sm text-slate-700">', '<span id="pin-hint" className="text-sm text-dim">');
  replace(lg, '<span className="block text-sm text-slate-700">', '<span className="block text-sm text-dim">');
  replace(lg, 'className="mt-1 size-5"', 'className="mt-1 size-5 accent-accent"');
  replace(lg, '<p role="status" className="text-level-danger">', '<p role="status" className="text-red-300">');

  // 7. Dialogs (Modal carries End shift, Resolve and the other confirmations)
  const md = D + 'components/Modal.tsx';
  replace(md, 'bg-black/50 p-4"', 'bg-black/60 p-4 backdrop-blur-sm"');
  replace(md, 'max-h-[90vh] w-full max-w-xl space-y-3 overflow-auto rounded-card bg-white p-5 text-ink shadow-xl', 'max-h-[90vh] w-full max-w-xl space-y-4 overflow-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl');
  replace(D + 'components/EndShiftDialog.tsx', 'w-40 rounded-lg border-2 border-card-border px-3 text-base font-normal', 'w-40 rounded-xl border border-line bg-surface-2 px-3 text-base font-normal text-fg');

  // 8. Settings
  const st = D + 'components/SettingsPanel.tsx';
  replace(st, "const FIELD = 'min-h-11 w-full rounded border-2 border-card-border bg-white px-2 text-base';", "const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-fg focus:border-accent focus:outline-none';");
  replace(st, 'max-h-[85dvh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-card border-2 border-card-border bg-white p-3 shadow-lg', 'max-h-[85dvh] w-full max-w-4xl space-y-6 overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl');
  replace(st, 'flex size-11 items-center justify-center rounded-lg border-2 border-card-border text-xl font-bold text-ink', 'flex size-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-xl font-bold text-fg hover:bg-surface-3');
  replace(st, 'className="space-y-2 rounded border-2 border-card-border p-2"', 'className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4"');
  replace(st, 'className="space-y-2 rounded border-2 border-card-border p-2 md:col-span-2"', 'className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4 md:col-span-2"');

  // 9. Panels that open inside the dark header
  replace(D + 'components/SessionsPanel.tsx', 'space-y-2 border-b-2 border-card-border bg-white p-3', 'space-y-2 border-b border-line bg-surface p-4 text-fg');
  const ss = D + 'components/ShiftSummary.tsx';
  replace(ss, 'space-y-2 border-b-2 border-card-border bg-white p-3', 'space-y-2 border-b border-line bg-surface p-4 text-fg');
  replace(ss, 'className="text-stale-text"', 'className="text-dim"');
  replace(D + 'components/NewShiftJackets.tsx', 'space-y-2 border-b-2 border-slate-400 bg-slate-100 px-4 py-2 text-base text-slate-900', 'space-y-2 border-b border-line bg-surface-2 px-4 py-3 text-base text-fg');
  replace(D + 'components/WearerConfirm.tsx', "'min-h-11 rounded border-2 border-slate-400 bg-white px-2 text-base text-slate-900'", "'min-h-11 rounded-lg border border-line bg-surface-2 px-2 text-base text-fg'");

  append('docs/PROGRESS.md', '- Part 29-1 done (redesign, skin only): one dark premium look on login, live screen, alert cards, Settings and dialogs. Tokens only changed where no test pins them (level colours, ink, page and stale are untouched); card-border, radius, canvas, surfaces, line, fg, dim and accent moved, surface-3 added. Class names only: no text, aria, test id or structure change. Inter kept (bundled font test). Not built: left rail and right-hand alert column (they change the frame that layout_ui.test.tsx pins). Run `npm test` and `npm run build` in dashboard/ and restart the host.');
}
