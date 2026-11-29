// patch-readings-flat.mjs
// Flattens the Readings block and the CO chart of the jacket card (approved mockup: readings-flat-mockup.html).
//  - Readings: no rounded box and no grey tile behind each reading. The tiles sit directly on the card, separated by thin, visible
//    divider lines between every row and every column (one line above and one below the block). Empty slots in the last row keep the lines complete.
//  - CO chart: no box around it. One hairline above it; the dots on the line use the card colour.
//  - CO chart text: "CO, last 30 minutes" and "No CO readings yet" are no longer drawn. They stay in the page for screen readers (sr-only),
//    so the chart still has a name and the existing tests still find the text.
//  - Header of the jacket card: "Not connected · Not ready"  ->  "Not connected & Not ready"
//
// Usage: drop this file in the repo root (PPE-MONITORING-main/) and run:   node patch-readings-flat.mjs     (--check = report only)
// Run it AFTER patch-jacket-panel-obsidian.mjs (it needs the Obsidian version of CoChart.tsx).
// Safe to run twice. Nothing is written unless every edit matches. CRLF kept. Backups: <file>.bak-flat
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const BASES = ['dashboard/src', 'src', '.'];
const base = BASES.find((b) => fs.existsSync(path.join(b, 'components', 'SidePanel.tsx')));
if (!base) { console.error('✖ Cannot find components/SidePanel.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
for (const f of ['SidePanel.tsx', 'CoChart.tsx', 'JacketPanel.tsx']) {
  if (!fs.existsSync(path.join(base, 'components', f))) { console.error(`✖ Cannot find components/${f}.`); process.exit(1); }
}
if (!fs.readFileSync(path.join(base, 'components', 'CoChart.tsx'), 'utf8').includes('obsidian-co-chart')) {
  console.error('✖ Run patch-jacket-panel-premium.mjs and patch-jacket-panel-obsidian.mjs first, then this one.'); process.exit(1);
}

const LINE = '#3a3f48'; // the divider colour (visible on the #111316 card; the old --color-line #1d2025 was almost the card colour)

const EDITS = {
  'components/SidePanel.tsx': [
    { // the grid: no rounded box, no outer side borders; the 1px gaps show the divider colour; one line above and below
      find: "embedded ? 'grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3' : 'space-y-1.5'",
      replace: `embedded ? 'grid grid-cols-2 gap-px border-y border-[${LINE}] bg-[${LINE}] md:grid-cols-3' : 'space-y-1.5'`,
    },
    { // each reading: card colour instead of a grey tile (only inside the jacket card; the stand-alone panel keeps its rows)
      find: "className={cn('bg-surface-2', embedded ? 'flex min-h-[5.75rem] flex-col gap-1.5 px-5 py-4' : 'flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl px-4 py-3')}",
      replace: "className={cn(embedded ? 'flex min-h-[5.75rem] flex-col gap-1.5 bg-surface px-[22px] py-[18px]' : 'flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-surface-2 px-4 py-3')}",
    },
    { // the empty slots that complete the last row: same card colour, so the lines run all the way across
      find: "className={cn('bg-surface-2', i >= (rows.length - 1) % 2",
      replace: "className={cn('bg-surface', i >= (rows.length - 1) % 2",
    },
  ],
  'components/CoChart.tsx': [
    { // no box around the chart: one hairline above it
      find: 'className="rounded-2xl border border-line bg-surface-2 px-6 py-5"',
      replace: 'className="mt-8 border-t border-line pt-6"',
    },
    { // "CO, last 30 minutes": not drawn, kept for screen readers (textContent stays "FF-01 CO, last 30 minutes")
      find: '<h2 className="m-0 text-lg font-semibold text-muted"><span className="sr-only">{alias} </span>CO, last {mins} minutes</h2>',
      replace: '<h2 className="sr-only">{alias} CO, last {mins} minutes</h2>',
    },
    { // "No CO readings yet": not drawn, kept for screen readers
      find: ": 'm-0 mt-2 text-xl font-semibold text-muted'}>",
      replace: ": 'sr-only'}>",
    },
    { // the dot at the newest point: card colour (there is no grey box behind the chart any more)
      find: 'border-2 border-accent bg-surface-2',
      replace: 'border-2 border-accent bg-surface',
    },
    { // the dot that follows the pointer
      find: 'border-2 border-fg bg-surface-2',
      replace: 'border-2 border-fg bg-surface',
    },
  ],
  'components/JacketPanel.tsx': [
    {
      find: "'Not connected · Not ready'",
      replace: "'Not connected & Not ready'",
    },
  ],
};

const plan = [];
let failed = false;
for (const [rel, edits] of Object.entries(EDITS)) {
  const file = path.join(base, rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); failed = true; continue; }
  const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n');
  let text = raw.replace(/\r\n/g, '\n'), applied = 0, skipped = 0;
  for (const e of edits) {
    const n = text.split(e.find).length - 1;
    if (n === 1) { text = text.replace(e.find, () => e.replace); applied++; }
    else if (n === 0 && text.includes(e.replace)) skipped++;
    else { console.error(`✖ ${rel}: expected 1 match, found ${n} for:\n    ${e.find.slice(0, 90).replace(/\n/g, '⏎')}`); failed = true; }
  }
  plan.push({ rel, file, raw, out: crlf ? text.replace(/\n/g, '\r\n') : text, applied, skipped });
}
if (failed) { console.error('\nNothing was written. The files differ from what this patch expects (pull the latest code and try again).'); process.exit(1); }

for (const p of plan) {
  if (p.applied === 0) { console.log(`= ${p.rel}: already patched (${p.skipped} edit${p.skipped === 1 ? '' : 's'} skipped)`); continue; }
  if (CHECK) { console.log(`~ ${p.rel}: would apply ${p.applied} edit${p.applied === 1 ? '' : 's'}${p.skipped ? `, ${p.skipped} already done` : ''}`); continue; }
  const bak = p.file + '.bak-flat';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, p.raw);
  fs.writeFileSync(p.file, p.out);
  console.log(`✔ ${p.rel}: applied ${p.applied}, skipped ${p.skipped}`);
}
console.log(CHECK ? '\nCheck only, no files changed.' : '\nDone. Run the dashboard tests (npm test in dashboard/) and look at the Dashboard tab.');
