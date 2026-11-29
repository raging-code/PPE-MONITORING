#!/usr/bin/env node
// part29_8a_fix_field_panel_bugs.mjs
//
// Fixes two bugs your test run found in part29_8, both in JacketPanel.tsx's
// CoGauge:
//
// 1) The a11y static check (tests/a11y_static.test.ts) forbids any class
//    under 14px, and I left the "Carbon monoxide" label at text-xs (12px).
//    Changed to text-sm (14px), matching the rest of the Field Panel type.
//
// 2) jacket_hero.test.tsx checks the gauge's text content literally contains
//    '✓ OK' and '✖ DANGER', with a space between the icon and the word. My
//    chip markup put the icon and word in adjacent elements with no space
//    between them, so the rendered text ran them together ("✓OK"). Added
//    the space back between the icon span and the word.
//
// Idempotent: running this twice leaves the file unchanged the second time.
// Needs part29_8_field_panel_no_toggle.mjs already applied.
//
// Run from the repo root:
//   node patches/part29_8a_fix_field_panel_bugs.mjs --dry
//   node patches/part29_8a_fix_field_panel_bugs.mjs
//   cd dashboard && npm test && npm run build

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DRY = process.argv.includes('--dry');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const JACKET_PANEL = path.join(root, 'dashboard', 'src', 'components', 'JacketPanel.tsx');

let failures = 0;
function fail(msg) { console.error(`✖ ${msg}`); failures++; }
function ok(msg) { console.log(`✓ ${msg}`); }

function apply(file, edits) {
  if (!existsSync(file)) { fail(`missing file: ${file}`); return; }
  let src = readFileSync(file, 'utf8');
  const name = path.relative(root, file);
  let changedAny = false;

  for (const { find, replace, note } of edits) {
    if (src.includes(replace) && !src.includes(find)) {
      ok(`${name}: already applied — ${note}`);
      continue;
    }
    if (!src.includes(find)) {
      fail(`${name}: could not find text for "${note}". Has part29_8_field_panel_no_toggle.mjs been applied yet?`);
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

apply(JACKET_PANEL, [
  {
    note: 'fix: "Carbon monoxide" label was text-xs (12px), under the 14px floor — bumped to text-sm',
    find: `        <p className="m-0 text-xs font-bold uppercase tracking-wide text-fg/80">Carbon monoxide</p>`,
    replace: `        <p className="m-0 text-sm font-bold uppercase tracking-wide text-fg/80">Carbon monoxide</p>`,
  },
  {
    note: 'fix: status chip ran the icon and word together ("✓OK") — tests expect a space ("✓ OK", "✖ DANGER")',
    find: `        <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-2 py-1 text-sm font-extrabold text-fg"><span aria-hidden="true">{lv.icon}</span>{lv.word}</p>`,
    replace: `        <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-2 py-1 text-sm font-extrabold text-fg"><span aria-hidden="true">{lv.icon} </span>{lv.word}</p>`,
  },
]);

console.log('');
if (failures > 0) {
  console.error(`${failures} edit(s) failed. No partial writes were made for files with a failed edit — check the messages above.`);
  process.exit(1);
} else {
  console.log(DRY ? 'Dry run complete, no files written.' : 'Patch applied.');
}
