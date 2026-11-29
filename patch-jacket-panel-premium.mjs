// patch-jacket-panel-premium.mjs
// Restyles the jacket card to the "A · Obsidian" look: flat surfaces (no gradients), hairline borders, big calm CO number, no bullet dots,
// no "Drag to turn the jacket" hint, and a cleaner CO line graph with the current reading at the top.
//
// Usage: drop this file in the repo root (PPE-MONITORING-main/) and run:   node patch-jacket-panel-premium.mjs
//        add --check to only report what would change.
// Safe to run twice: edits already applied are skipped. Nothing is written unless every edit matches. CRLF files keep CRLF. Backups: <file>.bak-premium
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const BASES = ['dashboard/src', 'src', '.'];
const base = BASES.find((b) => fs.existsSync(path.join(b, 'components', 'JacketPanel.tsx')));
if (!base) { console.error('✖ Cannot find components/JacketPanel.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }

const EDITS = {
 "components/JacketPanel.tsx": [
  {
   "find": "className=\"flex items-center gap-4 rounded-2xl border-2 border-surface-3 bg-canvas p-4 xl:w-[13rem] xl:flex-col xl:gap-2 xl:text-center\"",
   "replace": "className=\"flex items-center gap-5 rounded-3xl border border-line bg-canvas/80 p-5 xl:w-[14rem] xl:flex-col xl:gap-3 xl:text-center\""
  },
  {
   "find": "<circle cx=\"60\" cy=\"60\" r=\"50\" fill=\"none\" stroke=\"var(--color-surface-3)\" strokeWidth=\"10\" />",
   "replace": "<circle cx=\"60\" cy=\"60\" r=\"50\" fill=\"none\" stroke=\"var(--color-surface-3)\" strokeWidth=\"6\" />"
  },
  {
   "find": "strokeWidth=\"10\" strokeLinecap=\"round\"",
   "replace": "strokeWidth=\"6\" strokeLinecap=\"round\""
  },
  {
   "find": "        <circle cx=\"60\" cy=\"10\" r=\"4\" fill=\"var(--color-fg)\" />\n",
   "replace": ""
  },
  {
   "find": "<p className=\"m-0 text-sm font-bold uppercase tracking-wide text-fg/80\">Carbon monoxide</p>",
   "replace": "<p className=\"m-0 text-sm font-semibold text-dim\">Carbon monoxide</p>"
  },
  {
   "find": "text-5xl font-extrabold leading-none tracking-tight text-fg\">",
   "replace": "text-6xl font-extrabold leading-none tracking-tighter text-fg\">"
  },
  {
   "find": "<span className=\"text-base font-bold text-fg/80\"> ppm</span>",
   "replace": "<span className=\"text-lg font-semibold text-dim\"> ppm</span>"
  },
  {
   "find": "<p className=\"mt-2 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-2 py-1 text-sm font-extrabold text-fg\"><span aria-hidden=\"true\">{lv.icon} </span>{lv.word}</p>",
   "replace": "<p className=\"mt-3 inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-sm font-semibold text-fg/80\">{lv.icon !== '•' && <span aria-hidden=\"true\">{lv.icon} </span>}{lv.word}</p>"
  },
  {
   "find": "<p className=\"mt-2 text-sm font-semibold text-fg/70\">Warning",
   "replace": "<p className=\"mt-3 text-sm text-dim\">Warning"
  },
  {
   "find": "className=\"space-y-4 rounded-card border-2 border-surface-3 bg-surface p-4 sm:p-5\"",
   "replace": "className=\"space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-7\""
  },
  {
   "find": "rounded-2xl border border-surface-3 bg-surface-2 xl:h-[27rem]",
   "replace": "rounded-2xl border border-line bg-canvas xl:h-[27rem]"
  },
  {
   "find": "            <p className=\"m-0 mt-3 text-center text-sm font-semibold text-fg/70 xl:absolute xl:bottom-4 xl:left-1/2 xl:mt-0 xl:-translate-x-1/2\">Drag to turn the jacket. Press a box for details.</p>\n",
   "replace": ""
  }
 ],
 "components/SidePanel.tsx": [
  {
   "find": "'space-y-3 border-t-2 border-surface-3 pt-4'",
   "replace": "'space-y-4 border-t border-line pt-5'"
  },
  {
   "find": "<h2 className=\"m-0 text-sm font-bold uppercase tracking-wide text-fg/80\">",
   "replace": "<h2 className=\"m-0 text-sm font-semibold text-dim\">"
  },
  {
   "find": "'rounded-xl border border-surface-3 bg-surface-2 px-3 py-2.5'",
   "replace": "'rounded-xl border border-line bg-surface-2/60 px-4 py-3'"
  },
  {
   "find": "<dt className=\"text-sm font-bold text-fg/80\">",
   "replace": "<dt className=\"text-sm font-medium text-dim\">"
  },
  {
   "find": "'m-0 text-lg font-extrabold text-fg', r.tone === 'grey' && 'text-fg/80 text-base font-bold'",
   "replace": "'m-0 text-lg font-semibold text-fg', r.tone === 'grey' && 'text-dim text-base font-semibold'"
  }
 ],
 "index.css": [
  {
   "find": "background: radial-gradient(1100px 520px at 50% -160px, #1b2840 0%, transparent 70%) fixed, var(--color-canvas);",
   "replace": "background: var(--color-canvas);"
  },
  {
   "find": "background: linear-gradient(180deg, #19212c 0%, #151b24 100%);",
   "replace": "background: var(--color-surface);"
  }
 ]
};
const WHOLE = {
 "components/CoChart.tsx": {
  "marker": "// patch: premium-co-chart",
  "content": "import type { TrendLimits } from '../alerts/trend.ts';\nimport { plot, TREND_WINDOW_MS } from '../alerts/trend.ts';\n\nexport interface CoChartProps { alias: string; history: number[][] | undefined; now: number; limits: TrendLimits; unreliable?: boolean }\nconst LINE = { x1: 0, x2: 100, vectorEffect: 'non-scaling-stroke', strokeDasharray: '2 4', strokeWidth: 1.5, stroke: 'currentColor' } as const;\n\n// patch: premium-co-chart\n// One small CO chart per responder (3.2, decided): the current reading large at the top, then the last 30 minutes in ppm with dotted lines at the warning and\n// danger limits. Tier 1 has no forecast line. The line is the accent ink because the chart is a history, not a state: level colour stays on the cards.\n// Labels are HTML, so they stay at 14 px or more however the box is stretched.\nexport default function CoChart({ alias, history, now, limits, unreliable }: CoChartProps) {\n  const p = plot(history, now, limits), mins = TREND_WINDOW_MS / 60000;\n  const tail = p.segments.length ? p.segments[p.segments.length - 1].split(' ').pop() : undefined;\n  const end = tail ? tail.split(',').map(Number) : null; // [x %, y %] of the newest point\n  return (\n    <section aria-label={`${alias} CO trend`} data-testid=\"co-chart\" className=\"rounded-2xl border border-line bg-surface-2/60 p-5\">\n      <h2 className=\"m-0 text-sm font-semibold text-dim\"><span className=\"sr-only\">{alias} </span>CO, last {mins} minutes</h2>\n      <p data-testid=\"co-now\" className={p.last ? 'm-0 mt-1 text-4xl font-bold tracking-tight text-fg' : 'm-0 mt-2 text-lg font-semibold text-dim'}>{p.last ? `${p.last[1].toFixed(1)} ppm` : 'No CO readings yet'}</p>\n      <div className=\"relative mt-8 h-32 text-accent\">\n        <svg viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\" role=\"img\" aria-label={`CO in ppm, last ${mins} minutes, with lines at ${limits.warn} and ${limits.danger} ppm`} className=\"h-full w-full\">\n          <line data-testid=\"line-warn\" y1={p.yWarn} y2={p.yWarn} {...LINE} className=\"text-level-warning opacity-50\" />\n          <line data-testid=\"line-danger\" y1={p.yDanger} y2={p.yDanger} {...LINE} className=\"text-red-400 opacity-50\" />\n          {p.segments.map((s, i) => {\n            const pts = s.split(' ');\n            return (\n              <g key={i}>\n                <polygon points={`${s} ${pts[pts.length - 1].split(',')[0]},96 ${pts[0].split(',')[0]},96`} fill=\"currentColor\" opacity={0.08} />\n                <polyline data-testid=\"co-line\" points={s} fill=\"none\" stroke=\"currentColor\" strokeWidth={2} strokeLinecap=\"round\" strokeLinejoin=\"round\" vectorEffect=\"non-scaling-stroke\" />\n              </g>\n            );\n          })}\n        </svg>\n        {end && <span aria-hidden=\"true\" className=\"absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface-2\" style={{ left: `${end[0]}%`, top: `${end[1]}%` }} />}\n        <span className=\"absolute right-1 -translate-y-full px-1 text-sm font-medium text-dim\" style={{ top: `${p.yDanger}%` }}>{limits.danger} ppm danger</span>\n        <span className=\"absolute right-1 -translate-y-full px-1 text-sm font-medium text-level-warning\" style={{ top: `${p.yWarn}%` }}>{limits.warn} ppm warning</span>\n      </div>\n      <p className=\"mt-2 flex justify-between text-sm text-dim\"><span>{mins} min ago</span><span>now</span></p>\n      {unreliable && <p role=\"status\" className=\"mt-1 text-base font-semibold\">CO unreliable: no new points on the line</p>}\n    </section>\n  );\n}\n"
 }
};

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
  const bak = p.file + '.bak-premium';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, p.raw);
  fs.writeFileSync(p.file, p.out);
  console.log(`✔ ${p.rel}: applied ${p.applied}, skipped ${p.skipped}`);
}
console.log(CHECK ? '\nCheck only, no files changed.' : '\nDone. Run the dashboard tests (npm test in dashboard/) and look at the Dashboard tab.');
