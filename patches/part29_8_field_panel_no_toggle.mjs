#!/usr/bin/env node
// part29_8_field_panel_no_toggle.mjs
//
// Two changes, both in the jacket card:
//
// 1) Removes the visible Front/Back toggle buttons under the 3D stage.
//    `view` / `setView` and the "press a zone box, the jacket turns to
//    show it" behaviour are untouched — only the manual button row is
//    gone, since nothing else in the app drives `view` by name once it's
//    removed, and the zone-press path still calls `setView` directly.
//
// 2) Restyles the jacket card and the reading tiles to the "Field Panel"
//    look (01 of the high-visibility set): bigger bold numerals, a
//    solid-chip status pill instead of low-contrast text, a bordered gauge
//    card with a start-of-ring tick, thicker hairline dividers between the
//    reading tiles, and a two-line hint ("Drag to turn the jacket. Press a
//    box for details.") restored under the stage.
//
// Idempotent: running this twice leaves the files unchanged the second time.
// Run from the repo root:
//   node patches/part29_8_field_panel_no_toggle.mjs --dry
//   node patches/part29_8_field_panel_no_toggle.mjs
//   cd dashboard && npm test && npm run build
//
// Needs part29_6, part29_6a and part29_7/7a already applied (the Readings-
// inside-jacket-card layout). Touches JacketPanel.tsx and SidePanel.tsx only.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DRY = process.argv.includes('--dry');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dashSrc = path.join(root, 'dashboard', 'src', 'components');

const JACKET_PANEL = path.join(dashSrc, 'JacketPanel.tsx');
const SIDE_PANEL = path.join(dashSrc, 'SidePanel.tsx');

let failures = 0;
function fail(msg) { console.error(`✖ ${msg}`); failures++; }
function ok(msg) { console.log(`✓ ${msg}`); }

function apply(file, edits) {
  if (!existsSync(file)) { fail(`missing file: ${file}`); return; }
  let src = readFileSync(file, 'utf8');
  const name = path.relative(root, file);
  let changedAny = false;

  for (const { find, replace, note, optionalIfMissing } of edits) {
    if (src.includes(replace) && !src.includes(find)) {
      ok(`${name}: already applied — ${note}`);
      continue;
    }
    if (!src.includes(find)) {
      if (optionalIfMissing) { ok(`${name}: skip (pattern not found, optional) — ${note}`); continue; }
      fail(`${name}: could not find text for "${note}". File may have changed since this patch was written.`);
      continue;
    }
    const count = src.split(find).length - 1;
    if (count > 1) { fail(`${name}: pattern for "${note}" is not unique (${count} matches) — refusing to guess`); continue; }
    src = src.replace(find, replace);
    changedAny = true;
    ok(`${name}: applied — ${note}`);
  }

  if (changedAny && !DRY) writeFileSync(file, src, 'utf8');
  if (changedAny && DRY) ok(`${name}: dry run — no file written`);
}

// ---------------------------------------------------------------------
// JacketPanel.tsx
// ---------------------------------------------------------------------
apply(JACKET_PANEL, [
  {
    note: 'CoGauge: Field Panel style — bordered chip, bigger numerals, ring start-tick, solid status chip',
    find: `function CoGauge({ node }: { node: GridProps['node'] }) {
  const consts = useLive((s) => s.constants), lim = limitsFrom(consts), lv = levelView(node.level);
  const co = node.co_validity === 'UNRELIABLE' ? null : node.co_ppm, unreliable = co === null;
  const share = co === null ? 0 : Math.min(Math.max(co / lim.danger, 0), 1);
  return (
    <section aria-label="Carbon monoxide" data-testid="co-gauge" className="flex items-center gap-4 rounded-2xl border border-line bg-canvas/80 p-4 backdrop-blur xl:w-60 xl:flex-col xl:gap-2 xl:text-center">
      <svg width="104" height="104" viewBox="0 0 120 120" role="img" aria-label={unreliable ? 'CO unreliable' : \`CO \${Math.round(co ?? 0)} of \${lim.danger} ppm\`} className="shrink-0">
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--color-line)" strokeWidth="12" />
        <circle cx="60" cy="60" r="50" fill="none" stroke={TONE[node.level ?? ''] ?? '#9aa6ba'} strokeWidth="12" strokeLinecap="round" strokeDasharray={\`\${share * RING} \${RING}\`} transform="rotate(-90 60 60)" />
      </svg>
      <div>
        <p className="m-0 text-sm font-semibold text-dim">Carbon monoxide</p>
        <p className="m-0 text-5xl font-bold leading-none tracking-tight">{co === null ? '?' : Math.round(co)}<span className="text-lg font-semibold text-dim"> ppm</span></p>
        <p className="mt-2 text-base font-bold"><span aria-hidden="true">{lv.icon} </span>{lv.word}</p>
        <p className="mt-1 text-sm text-dim">Warning {lim.warn} · Danger {lim.danger}</p>
      </div>
    </section>
  );
}`,
    replace: `function CoGauge({ node }: { node: GridProps['node'] }) {
  const consts = useLive((s) => s.constants), lim = limitsFrom(consts), lv = levelView(node.level);
  const co = node.co_validity === 'UNRELIABLE' ? null : node.co_ppm, unreliable = co === null;
  const share = co === null ? 0 : Math.min(Math.max(co / lim.danger, 0), 1);
  return (
    <section aria-label="Carbon monoxide" data-testid="co-gauge" className="flex items-center gap-4 rounded-2xl border-2 border-surface-3 bg-canvas p-4 xl:w-[13rem] xl:flex-col xl:gap-2 xl:text-center">
      <svg width="88" height="88" viewBox="0 0 120 120" role="img" aria-label={unreliable ? 'CO unreliable' : \`CO \${Math.round(co ?? 0)} of \${lim.danger} ppm\`} className="shrink-0">
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--color-surface-3)" strokeWidth="10" />
        <circle cx="60" cy="60" r="50" fill="none" stroke={TONE[node.level ?? ''] ?? '#6b7484'} strokeWidth="10" strokeLinecap="round" strokeDasharray={\`\${share * RING} \${RING}\`} transform="rotate(-90 60 60)" />
        <circle cx="60" cy="10" r="4" fill="var(--color-fg)" />
      </svg>
      <div>
        <p className="m-0 text-xs font-bold uppercase tracking-wide text-fg/80">Carbon monoxide</p>
        <p className="m-0 mt-1 text-5xl font-extrabold leading-none tracking-tight text-fg">{co === null ? '?' : Math.round(co)}<span className="text-base font-bold text-fg/80"> ppm</span></p>
        <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-2 py-1 text-sm font-extrabold text-fg"><span aria-hidden="true">{lv.icon}</span>{lv.word}</p>
        <p className="mt-2 text-sm font-semibold text-fg/70">Warning {lim.warn} · Danger {lim.danger}</p>
      </div>
    </section>
  );
}`,
  },
  {
    note: 'jacket card outer shell — thicker border, matte Field Panel background',
    find: `    <section aria-label="Jacket overview" className="panel space-y-4 rounded-card border border-line p-4 sm:p-5">`,
    replace: `    <section aria-label="Jacket overview" className="space-y-4 rounded-card border-2 border-surface-3 bg-surface p-4 sm:p-5">`,
  },
  {
    note: 'remove the Front/Back toggle button group under the 3D stage (view/setView logic kept — zone presses still call setView)',
    find: `            <div className="mt-3 flex items-center justify-center gap-3 xl:absolute xl:bottom-3 xl:left-1/2 xl:mt-0 xl:-translate-x-1/2">
              <div className="flex gap-1 rounded-xl border border-line bg-canvas/80 p-1 backdrop-blur" role="group" aria-label="Side of the jacket">
                {(['front', 'back'] as const).map((n) => (
                  <button key={n} type="button" aria-pressed={view.name === n} onClick={() => setView((v) => ({ name: n, n: v.n + 1 }))}
                    className={\`min-h-11 rounded-lg px-5 text-base font-semibold \${view.name === n ? 'bg-accent text-canvas' : 'text-fg'}\`}>{n === 'front' ? 'Front' : 'Back'}</button>
                ))}
              </div>
            </div>
            <p className="m-0 mt-2 text-center text-sm text-dim xl:absolute xl:bottom-5 xl:right-4 xl:mt-0">Drag to turn the jacket. Press a box for details.</p>`,
    replace: `            <p className="m-0 mt-3 text-center text-sm font-semibold text-fg/70 xl:absolute xl:bottom-4 xl:left-1/2 xl:mt-0 xl:-translate-x-1/2">Drag to turn the jacket. Press a box for details.</p>`,
  },
  {
    note: '3D stage canvas background — flatter Field Panel surface instead of radial glow',
    find: `            <div role="img" aria-label="3D jacket" className="h-[20rem] w-full touch-none rounded-2xl bg-[radial-gradient(circle_at_50%_45%,#1d2940,#0f1623_70%)] xl:h-[27rem]">`,
    replace: `            <div role="img" aria-label="3D jacket" className="h-[20rem] w-full touch-none rounded-2xl border border-surface-3 bg-surface-2 xl:h-[27rem]">`,
  },
  {
    note: '3D-unavailable fallback message — bolder text, thicker dashed border to match Field Panel contrast',
    find: `      {draw && state === 'failed' && <p role="status" data-testid="jacket3d-fallback" className="mt-4 rounded-card border-2 border-dashed border-dim p-3 text-base font-semibold">3D view unavailable. The component rows show every state.</p>}`,
    replace: `      {draw && state === 'failed' && <p role="status" data-testid="jacket3d-fallback" className="mt-4 rounded-card border-2 border-dashed border-surface-3 bg-surface-2 p-3 text-base font-bold text-fg">3D view unavailable. The component rows show every state.</p>}`,
  },
]);

// ---------------------------------------------------------------------
// SidePanel.tsx — Field Panel tile styling (bigger, bolder, thicker dividers)
// ---------------------------------------------------------------------
apply(SIDE_PANEL, [
  {
    note: 'embedded reading tiles — bolder label/value weight and a visible tile border (was a borderless surface-2 fill)',
    find: `        <div key={r.id} data-testid={\`row-\${r.id}\`} data-tone={r.tone} className={cn('rounded-xl bg-surface-2 px-3 py-2', embedded ? 'flex flex-col gap-0.5' : 'flex flex-wrap items-baseline justify-between gap-x-3')}>
          <dt className="text-sm font-semibold text-dim">{r.label}</dt>
          <dd className={cn('m-0 text-base font-bold', r.tone === 'grey' && 'text-dim', r.tone === 'warning' && 'underline decoration-2', r.tone === 'danger' && 'text-red-400')}>
            <span aria-hidden="true">{r.tone === 'grey' ? '? ' : r.tone === 'warning' ? '▲ ' : r.tone === 'danger' ? '✖ ' : ''}</span>{r.text}
          </dd>
        </div>`,
    replace: `        <div key={r.id} data-testid={\`row-\${r.id}\`} data-tone={r.tone} className={cn('rounded-xl border border-surface-3 bg-surface-2 px-3 py-2.5', embedded ? 'flex flex-col gap-1' : 'flex flex-wrap items-baseline justify-between gap-x-3')}>
          <dt className="text-sm font-bold text-fg/80">{r.label}</dt>
          <dd className={cn('m-0 text-lg font-extrabold text-fg', r.tone === 'grey' && 'text-fg/80 text-base font-bold', r.tone === 'warning' && 'underline decoration-2', r.tone === 'danger' && 'text-red-400')}>
            <span aria-hidden="true">{r.tone === 'grey' ? '? ' : r.tone === 'warning' ? '▲ ' : r.tone === 'danger' ? '✖ ' : ''}</span>{r.text}
          </dd>
        </div>`,
  },
  {
    note: 'embedded Readings heading + top divider — thicker hairline to match Field Panel',
    find: `    <aside aria-label="Readings" data-testid="side" className={cn(embedded ? 'space-y-3 border-t border-line pt-4' : 'panel space-y-3 rounded-card border border-line p-4 sm:p-5')}>
      <h2 className="m-0 text-base font-bold text-dim"><span className="sr-only">{node.alias} readings</span><span aria-hidden="true">Readings</span></h2>`,
    replace: `    <aside aria-label="Readings" data-testid="side" className={cn(embedded ? 'space-y-3 border-t-2 border-surface-3 pt-4' : 'panel space-y-3 rounded-card border border-line p-4 sm:p-5')}>
      <h2 className="m-0 text-sm font-bold uppercase tracking-wide text-fg/80"><span className="sr-only">{node.alias} readings</span><span aria-hidden="true">Readings</span></h2>`,
  },
]);

console.log('');
if (failures > 0) {
  console.error(`${failures} edit(s) failed. No partial writes were made for files with a failed edit — check the messages above.`);
  process.exit(1);
} else {
  console.log(DRY ? 'Dry run complete, no files written.' : 'Patch applied.');
}
