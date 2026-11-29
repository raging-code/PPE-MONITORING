// patch-jacket-panel-obsidian.mjs
// Makes the dashboard match the approved "A · Obsidian" design (Jacket_Panel_A_Obsidian_v2.html). Run AFTER patch-jacket-panel-premium.mjs.
//  - index.css: the navy palette becomes the neutral near-black Obsidian palette (canvas #07080a, card #111316, tiles #15171b, hairlines, ice-blue accent)
//  - jacket card: no box around the 3D stage; CO is a big number on the right with a thin level bar (no ring, no boxed card)
//  - Readings tiles and the CO chart: borderless soft tiles
//  - "FF-01 Not connected" card: no bullet, no dashed border; logo badge in TopStrip: no gradient
//
// Usage: drop this file in the repo root (PPE-MONITORING-main/) and run:   node patch-jacket-panel-obsidian.mjs     (--check = report only)
// Safe to run twice. Nothing is written unless every edit matches. CRLF kept. Backups: <file>.bak-obsidian
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const BASES = ['dashboard/src', 'src', '.'];
const base = BASES.find((b) => fs.existsSync(path.join(b, 'components', 'JacketPanel.tsx')));
if (!base) { console.error('✖ Cannot find components/JacketPanel.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
if (!fs.readFileSync(path.join(base, 'components', 'CoChart.tsx'), 'utf8').includes('premium-co-chart')) { console.error('✖ Run patch-jacket-panel-premium.mjs first, then this one.'); process.exit(1); }

const EDITS = {
 "components/JacketPanel.tsx": [
  {
   "find": "    <section aria-label=\"Carbon monoxide\" data-testid=\"co-gauge\" className=\"flex items-center gap-5 rounded-3xl border border-line bg-canvas/80 p-5 xl:w-[14rem] xl:flex-col xl:gap-3 xl:text-center\">\n      <svg width=\"88\" height=\"88\" viewBox=\"0 0 120 120\" role=\"img\" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`} className=\"shrink-0\">\n        <circle cx=\"60\" cy=\"60\" r=\"50\" fill=\"none\" stroke=\"var(--color-surface-3)\" strokeWidth=\"6\" />\n        <circle cx=\"60\" cy=\"60\" r=\"50\" fill=\"none\" stroke={TONE[node.level ?? ''] ?? '#6b7484'} strokeWidth=\"6\" strokeLinecap=\"round\" strokeDasharray={`${share * RING} ${RING}`} transform=\"rotate(-90 60 60)\" />\n      </svg>\n      <div>\n        <p className=\"m-0 text-sm font-semibold text-dim\">Carbon monoxide</p>\n        <p className=\"m-0 mt-1 text-6xl font-extrabold leading-none tracking-tighter text-fg\">{co === null ? '?' : Math.round(co)}<span className=\"text-lg font-semibold text-dim\"> ppm</span></p>\n        <p className=\"mt-3 inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-sm font-semibold text-fg/80\">{lv.icon !== '•' && <span aria-hidden=\"true\">{lv.icon} </span>}{lv.word}</p>\n        <p className=\"mt-3 text-sm text-dim\">Warning {lim.warn} · Danger {lim.danger}</p>\n      </div>\n    </section>\n",
   "replace": "    <section aria-label=\"Carbon monoxide\" data-testid=\"co-gauge\" className=\"flex flex-col gap-1 xl:w-[15rem] xl:items-end xl:text-right\">\n      <p className=\"m-0 text-sm font-semibold text-dim\">Carbon monoxide</p>\n      <p role=\"img\" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`} className=\"m-0 mt-1 text-7xl font-extrabold leading-none tracking-tighter text-fg\">{co === null ? '?' : Math.round(co)}<span className=\"text-xl font-semibold text-dim\"> ppm</span></p>\n      <div aria-hidden=\"true\" className=\"mt-4 h-0.5 w-full overflow-hidden rounded-full bg-surface-3\"><div className=\"h-full rounded-full\" style={{ width: `${share * 100}%`, background: TONE[node.level ?? ''] ?? '#6b7484' }} /></div>\n      <p className=\"mt-3 inline-flex w-fit items-center gap-1 rounded-full border border-line px-3 py-1 text-sm font-semibold text-fg/80\">{lv.icon !== '•' && <span aria-hidden=\"true\">{lv.icon} </span>}{lv.word}</p>\n      <p className=\"m-0 mt-2 text-sm text-dim\">Warning {lim.warn} · Danger {lim.danger}</p>\n    </section>\n"
  },
  {
   "find": "const RING = 2 * Math.PI * 50;\n",
   "replace": ""
  },
  {
   "find": "rounded-2xl border border-line bg-canvas xl:h-[27rem]",
   "replace": "rounded-2xl xl:h-[27rem]"
  },
  {
   "find": "mt-3 xl:absolute xl:right-4 xl:top-4 xl:mt-0",
   "replace": "mt-3 xl:absolute xl:right-8 xl:top-1/2 xl:mt-0 xl:-translate-y-1/2"
  }
 ],
 "components/SidePanel.tsx": [
  {
   "find": "'rounded-xl border border-line bg-surface-2/60 px-4 py-3'",
   "replace": "'rounded-xl bg-surface-2 px-4 py-3'"
  }
 ],
 "components/CoChart.tsx": [
  {
   "find": "rounded-2xl border border-line bg-surface-2/60 p-5",
   "replace": "rounded-2xl bg-surface-2 p-5"
  }
 ],
 "components/NotConnectedCard.tsx": [
  {
   "find": "rounded-2xl border-2 border-dashed border-dim bg-surface/60 px-5 py-3 text-dim",
   "replace": "rounded-2xl border border-line bg-surface px-5 py-3 text-dim"
  },
  {
   "find": "<span aria-hidden=\"true\">•</span>",
   "replace": ""
  }
 ],
 "components/TopStrip.tsx": [
  {
   "find": "bg-gradient-to-br from-accent to-[#5b8cff]",
   "replace": "bg-accent"
  }
 ],
 "index.css": [
  {
   "find": "--color-card-border: #263040;",
   "replace": "--color-card-border: #2a2d33;"
  },
  {
   "find": "--color-canvas: #0f141b;",
   "replace": "--color-canvas: #07080a;"
  },
  {
   "find": "--color-surface: #151b24;",
   "replace": "--color-surface: #111316;"
  },
  {
   "find": "--color-surface-2: #1c2430;",
   "replace": "--color-surface-2: #15171b;"
  },
  {
   "find": "--color-surface-3: #243040;",
   "replace": "--color-surface-3: #202328;"
  },
  {
   "find": "--color-line: #263040;",
   "replace": "--color-line: #1d2025;"
  },
  {
   "find": "--color-fg: #e9edf3;",
   "replace": "--color-fg: #f3f4f6;"
  },
  {
   "find": "--color-dim: #8e9aab;",
   "replace": "--color-dim: #82899a;"
  },
  {
   "find": "--color-accent: #8cb4ff;",
   "replace": "--color-accent: #8fb8ff;"
  },
  {
   "find": "scrollbar-color: #354156 transparent;",
   "replace": "scrollbar-color: #2a2d33 transparent;"
  }
 ]
};
const WHOLE = {};

const plan = [];
let failed = false;
const files = new Set([...Object.keys(EDITS), ...Object.keys(WHOLE)]);
for (const rel of files) {
  const file = path.join(base, rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); failed = true; continue; }
  const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n');
  let text = raw.replace(/\r\n/g, '\n'), applied = 0, skipped = 0;
  if (WHOLE[rel]) {
    if (text.includes(WHOLE[rel].marker)) skipped++; else { text = WHOLE[rel].content; applied++; }
  }
  for (const e of EDITS[rel] ?? []) {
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
  if (CHECK) { console.log(`~ ${p.rel}: would apply ${p.applied} edit${p.applied === 1 ? '' : 's'}`); continue; }
  const bak = p.file + '.bak-obsidian';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, p.raw);
  fs.writeFileSync(p.file, p.out);
  console.log(`✔ ${p.rel}: applied ${p.applied}, skipped ${p.skipped}`);
}
console.log(CHECK ? '\nCheck only, no files changed.' : '\nDone. Run the dashboard tests (npm test in dashboard/) and look at the Dashboard tab.');
