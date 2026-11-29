// patch-jacket-panel-layout.mjs
// Makes the jacket card match the reference layout (Jacket_Panel_A_Obsidian_v2.html) exactly. Run AFTER patch-jacket-panel-obsidian.mjs.
//  - top line inside the card: FF-01 / Worn by ... on the left, "Not connected · Not ready" on the right, hairline under it
//  - hero row: the 3D jacket on the left, the CO reading on the right (big number, status pill, Warning/Danger) - no more floating card
//  - Readings: one joined 3-column hairline grid (like the reference), with the CO chart full width underneath instead of beside it
//  - CO chart: current value top left, Peak/Avg top right, hover shows the reading at that minute
//
// Usage: drop this file in the repo root (PPE-MONITORING-main/) and run:   node patch-jacket-panel-layout.mjs     (--check = report only)
// Safe to run twice. Nothing is written unless every edit matches. CRLF kept. Backups: <file>.bak-layout
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const BASES = ['dashboard/src', 'src', '.'];
const base = BASES.find((b) => fs.existsSync(path.join(b, 'components', 'JacketPanel.tsx')));
if (!base) { console.error('✖ Cannot find components/JacketPanel.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const jp = fs.readFileSync(path.join(base, 'components', 'JacketPanel.tsx'), 'utf8');
if (!jp.includes('xl:items-end') && !jp.includes('jacket-header')) { console.error('✖ Run patch-jacket-panel-premium.mjs and then patch-jacket-panel-obsidian.mjs first, then this one.'); process.exit(1); }

const EDITS = {
 "components/JacketPanel.tsx": [
  {
   "find": "import { useLive } from '../store/live.ts';\n",
   "replace": "import { useLive } from '../store/live.ts';\nimport { useWearers } from '../store/wearers.ts';\n"
  },
  {
   "find": "  const share = co === null ? 0 : Math.min(Math.max(co / lim.danger, 0), 1);\n",
   "replace": ""
  },
  {
   "find": "    <section aria-label=\"Carbon monoxide\" data-testid=\"co-gauge\" className=\"flex flex-col gap-1 xl:w-[15rem] xl:items-end xl:text-right\">\n      <p className=\"m-0 text-sm font-semibold text-dim\">Carbon monoxide</p>\n      <p role=\"img\" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`} className=\"m-0 mt-1 text-7xl font-extrabold leading-none tracking-tighter text-fg\">{co === null ? '?' : Math.round(co)}<span className=\"text-xl font-semibold text-dim\"> ppm</span></p>\n      <div aria-hidden=\"true\" className=\"mt-4 h-0.5 w-full overflow-hidden rounded-full bg-surface-3\"><div className=\"h-full rounded-full\" style={{ width: `${share * 100}%`, background: TONE[node.level ?? ''] ?? '#6b7484' }} /></div>\n      <p className=\"mt-3 inline-flex w-fit items-center gap-1 rounded-full border border-line px-3 py-1 text-sm font-semibold text-fg/80\">{lv.icon !== '•' && <span aria-hidden=\"true\">{lv.icon} </span>}{lv.word}</p>\n      <p className=\"m-0 mt-2 text-sm text-dim\">Warning {lim.warn} · Danger {lim.danger}</p>\n    </section>\n",
   "replace": "    <section aria-label=\"Carbon monoxide\" data-testid=\"co-gauge\" className=\"flex flex-col items-center gap-1 text-center xl:w-[16rem] xl:items-end xl:text-right\">\n      <p className=\"m-0 text-sm font-semibold text-dim\">Carbon monoxide</p>\n      <p role=\"img\" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`} className=\"m-0 mt-1.5 text-[68px] font-extrabold leading-none tracking-[-0.035em] text-fg\" style={node.level === 'WARNING' || node.level === 'DANGER' ? { color: TONE[node.level] } : undefined}>{co === null ? '?' : Math.round(co)}<span className=\"ml-1 text-[17px] font-semibold tracking-normal text-dim\">ppm</span></p>\n      <p className=\"mt-3.5 inline-flex w-fit items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm font-semibold text-dim\">{lv.icon !== '•' && <span aria-hidden=\"true\">{lv.icon} </span>}{lv.word}</p>\n      <p className=\"m-0 mt-3 text-sm text-dim\">Warning <b className=\"font-semibold text-fg/80\">{lim.warn}</b> · Danger <b className=\"font-semibold text-fg/80\">{lim.danger}</b></p>\n    </section>\n"
  },
  {
   "find": "        <section aria-label=\"3D jacket\" data-testid=\"jacket3d\" className=\"space-y-3\">\n          <div className=\"relative\">\n            <div role=\"img\" aria-label=\"3D jacket\" className=\"h-[20rem] w-full touch-none rounded-2xl xl:h-[27rem]\">\n              <Suspense fallback={<p role=\"status\" className=\"p-4 text-base font-semibold\">Loading 3D jacket…</p>}>\n                <Boundary key={props.node.node_id} text=\"3D view unavailable\">\n                  <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={focus} onFocus={pick} view={view} onReady={onReady} onFail={onFail} />\n                </Boundary>\n              </Suspense>\n            </div>\n            <div className=\"mt-3 xl:absolute xl:right-8 xl:top-1/2 xl:mt-0 xl:-translate-y-1/2\"><CoGauge node={props.node} /></div>\n            <ZoneLegend zones={zones} focus={focus} onFocus={pick} alias={props.node.alias} />\n            {focusZone && <div className=\"mt-3 xl:absolute xl:left-4 xl:top-4 xl:mt-0\"><ZoneInfo zone={focusZone} onClose={() => setFocus(null)} /></div>}\n          </div>\n        </section>\n      ) : <CoGauge node={props.node} />}\n",
   "replace": "        <section aria-label=\"3D jacket\" data-testid=\"jacket3d\" className=\"grid items-center gap-8 xl:grid-cols-[minmax(0,1fr)_auto] xl:gap-10\">\n          <div className=\"relative\">\n            <div role=\"img\" aria-label=\"3D jacket\" className=\"h-[19rem] w-full touch-none rounded-2xl xl:h-[22rem]\">\n              <Suspense fallback={<p role=\"status\" className=\"p-4 text-base font-semibold\">Loading 3D jacket…</p>}>\n                <Boundary key={props.node.node_id} text=\"3D view unavailable\">\n                  <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={focus} onFocus={pick} view={view} onReady={onReady} onFail={onFail} />\n                </Boundary>\n              </Suspense>\n            </div>\n            <ZoneLegend zones={zones} focus={focus} onFocus={pick} alias={props.node.alias} />\n            {focusZone && <div className=\"mt-3 xl:absolute xl:left-4 xl:top-4 xl:mt-0\"><ZoneInfo zone={focusZone} onClose={() => setFocus(null)} /></div>}\n          </div>\n          <CoGauge node={props.node} />\n        </section>\n      ) : <CoGauge node={props.node} />}\n"
  },
  {
   "find": "<section aria-label=\"Jacket overview\" className=\"space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-7\">",
   "replace": "<section aria-label=\"Jacket overview\" className=\"rounded-3xl border border-line bg-surface\">\n      <JacketHeader node={props.node} />\n      <div className=\"space-y-6 p-5 sm:p-7\">"
  },
  {
   "find": "      {children}\n    </section>",
   "replace": "      {children}\n      </div>\n    </section>"
  },
  {
   "find": "// The stage: the jacket in the middle of the card, ",
   "replace": "// The top line of the card (Obsidian design): who wears this jacket on the left, the link state on the right.\nfunction JacketHeader({ node }: { node: GridProps['node'] }) {\n  const wearer = useWearers((s) => s.byNode[node.node_id]) ?? null, monitoring = useLive((s) => s.monitoringActive);\n  const status = node.last_rx_ts !== null ? 'Connected' : monitoring ? 'Not connected' : 'Not connected · Not ready';\n  return (\n    <div data-testid=\"jacket-header\" className=\"flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-7 sm:py-5\">\n      <div><p className=\"m-0 text-base font-bold tracking-tight text-fg\">{node.alias}</p>{wearer && <p className=\"m-0 mt-0.5 text-sm text-dim\">Worn by {wearer}</p>}</div>\n      <p className=\"m-0 text-sm font-semibold text-dim\">{status}</p>\n    </div>\n  );\n}\n\n// The stage: the jacket in the middle of the card, "
  }
 ],
 "components/SidePanel.tsx": [
  {
   "find": "embedded ? 'grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4' : 'space-y-1.5'",
   "replace": "embedded ? 'grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3' : 'space-y-1.5'"
  },
  {
   "find": "'rounded-xl bg-surface-2 px-4 py-3', embedded ? 'flex flex-col gap-1' : 'flex flex-wrap items-baseline justify-between gap-x-3'",
   "replace": "'bg-surface-2', embedded ? 'flex min-h-[4.75rem] flex-col gap-1.5 px-5 py-4' : 'flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl px-4 py-3'"
  },
  {
   "find": "'m-0 text-lg font-semibold text-fg'",
   "replace": "'m-0 text-[15px] font-semibold text-fg'"
  },
  {
   "find": "      ))}\n    </dl>",
   "replace": "      ))}\n      {embedded && Array.from({ length: Math.max((3 - ((rows.length - 1) % 3)) % 3, (rows.length - 1) % 2) }, (_, i) => (\n        <div key={`fill-${i}`} aria-hidden=\"true\" className={cn('bg-surface-2', i >= (rows.length - 1) % 2 && 'hidden md:block', i >= (3 - ((rows.length - 1) % 3)) % 3 && 'md:hidden')} />\n      ))}\n    </dl>"
  },
  {
   "find": "        ? <div className=\"grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]\"><div className=\"space-y-3\">{list}{more}</div>{chart}</div>",
   "replace": "        ? <div className=\"space-y-4\">{list}{more}{chart}</div>"
  }
 ]
};
const WHOLE = {
 "components/CoChart.tsx": {
  "marker": "obsidian-co-chart",
  "content": "import { useState, type PointerEvent } from 'react';\nimport type { TrendLimits } from '../alerts/trend.ts';\nimport { plot, TREND_WINDOW_MS } from '../alerts/trend.ts';\n\nexport interface CoChartProps { alias: string; history: number[][] | undefined; now: number; limits: TrendLimits; unreliable?: boolean }\nconst LINE = { x1: 0, x2: 100, vectorEffect: 'non-scaling-stroke', strokeDasharray: '2 4', strokeWidth: 1.5, stroke: 'currentColor' } as const;\n\n// patch: premium-co-chart obsidian-co-chart\n// One small CO chart per responder (3.2, decided), in the Obsidian look: the current reading large at the top left, Peak and Avg at the top right, then the last\n// 30 minutes in ppm with dotted lines at the warning and danger limits. Moving over the chart shows the reading at that minute. Tier 1 has no forecast line.\n// The line is the accent ink because the chart is a history, not a state: level colour stays on the cards. Labels are HTML, so they stay at 14 px or more.\nexport default function CoChart({ alias, history, now, limits, unreliable }: CoChartProps) {\n  const p = plot(history, now, limits), mins = TREND_WINDOW_MS / 60000, from = now - TREND_WINDOW_MS;\n  const pts = (history ?? []).filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[0] >= from && q[0] <= now).map((q) => [q[0], Math.min(Math.max(q[1], 0), limits.clampMax)]);\n  const top = Math.max(limits.danger, ...pts.map((q) => q[1])), yOf = (ppm: number) => 4 + (1 - ppm / top) * 92; // the same scale as plot() in alerts/trend.ts\n  const peak = Math.max(0, ...pts.map((q) => q[1])), avg = pts.length ? pts.reduce((a, q) => a + q[1], 0) / pts.length : 0;\n  const [hov, setHov] = useState<number | null>(null);\n  const h = hov !== null && hov < pts.length ? pts[hov] : null, hx = h ? ((h[0] - from) / TREND_WINDOW_MS) * 100 : 0, ago = h ? Math.round((now - h[0]) / 60000) : 0;\n  const tail = p.segments.length ? p.segments[p.segments.length - 1].split(' ').pop() : undefined;\n  const end = tail ? tail.split(',').map(Number) : null; // [x %, y %] of the newest point\n  const onMove = (e: PointerEvent<HTMLDivElement>) => {\n    if (!pts.length) return;\n    const r = e.currentTarget.getBoundingClientRect(), t = from + ((e.clientX - r.left) / r.width) * TREND_WINDOW_MS;\n    let best = 0;\n    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[best][0] - t)) best = i;\n    setHov(best);\n  };\n  return (\n    <section aria-label={`${alias} CO trend`} data-testid=\"co-chart\" className=\"rounded-2xl border border-line bg-surface-2 px-6 py-5\">\n      <div className=\"flex items-end justify-between gap-4\">\n        <div>\n          <h2 className=\"m-0 text-sm font-semibold text-dim\"><span className=\"sr-only\">{alias} </span>CO, last {mins} minutes</h2>\n          <p data-testid=\"co-now\" className={p.last ? 'm-0 mt-1.5 text-[34px] font-bold leading-tight tracking-tight text-fg' : 'm-0 mt-2 text-lg font-semibold text-dim'}>{p.last ? `${p.last[1].toFixed(1)} ppm` : 'No CO readings yet'}</p>\n        </div>\n        {pts.length > 0 && (\n          <p className=\"m-0 flex items-center gap-4 text-sm text-dim\">\n            <span>Peak <b className=\"ml-1 font-semibold text-fg\">{peak.toFixed(0)}</b></span>\n            <span aria-hidden=\"true\" className=\"h-3 w-px bg-line\" />\n            <span>Avg <b className=\"ml-1 font-semibold text-fg\">{avg.toFixed(0)}</b></span>\n          </p>\n        )}\n      </div>\n      <div className=\"relative mt-8 h-32 text-accent\" onPointerMove={onMove} onPointerLeave={() => setHov(null)}>\n        <svg viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\" role=\"img\" aria-label={`CO in ppm, last ${mins} minutes, with lines at ${limits.warn} and ${limits.danger} ppm`} className=\"h-full w-full\">\n          <line data-testid=\"line-warn\" y1={p.yWarn} y2={p.yWarn} {...LINE} className=\"text-level-warning opacity-50\" />\n          <line data-testid=\"line-danger\" y1={p.yDanger} y2={p.yDanger} {...LINE} className=\"text-red-400 opacity-50\" />\n          {p.segments.map((s, i) => {\n            const q = s.split(' ');\n            return (\n              <g key={i}>\n                <polygon points={`${s} ${q[q.length - 1].split(',')[0]},96 ${q[0].split(',')[0]},96`} fill=\"currentColor\" opacity={0.08} />\n                <polyline data-testid=\"co-line\" points={s} fill=\"none\" stroke=\"currentColor\" strokeWidth={2} strokeLinecap=\"round\" strokeLinejoin=\"round\" vectorEffect=\"non-scaling-stroke\" />\n              </g>\n            );\n          })}\n        </svg>\n        {end && <span aria-hidden=\"true\" className=\"pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface-2\" style={{ left: `${end[0]}%`, top: `${end[1]}%` }} />}\n        {h && (\n          <>\n            <span aria-hidden=\"true\" className=\"pointer-events-none absolute inset-y-0 w-px bg-fg/20\" style={{ left: `${hx}%` }} />\n            <span aria-hidden=\"true\" className=\"pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fg bg-surface-2\" style={{ left: `${hx}%`, top: `${yOf(h[1])}%` }} />\n            <span aria-hidden=\"true\" className=\"pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-line bg-surface px-2 py-1 text-sm font-semibold text-fg\" style={{ left: `${Math.min(Math.max(hx, 14), 86)}%`, top: `${Math.max(yOf(h[1]) - 8, 0)}%` }}>{h[1].toFixed(1)} ppm · {ago === 0 ? 'now' : `${ago} min ago`}</span>\n          </>\n        )}\n        <span className=\"pointer-events-none absolute right-1 -translate-y-full px-1 text-sm font-medium text-dim\" style={{ top: `${p.yDanger}%` }}>{limits.danger} ppm danger</span>\n        <span className=\"pointer-events-none absolute right-1 -translate-y-full px-1 text-sm font-medium text-level-warning\" style={{ top: `${p.yWarn}%` }}>{limits.warn} ppm warning</span>\n      </div>\n      <p className=\"mt-2 flex justify-between text-sm text-dim\"><span>{mins} min ago</span><span>now</span></p>\n      {unreliable && <p role=\"status\" className=\"mt-1 text-base font-semibold\">CO unreliable: no new points on the line</p>}\n    </section>\n  );\n}\n"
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
    const done = e.replace === '' ? n === 0 : text.includes(e.replace);
    if (done) skipped++;
    else if (n === 1) { text = text.replace(e.find, () => e.replace); applied++; }
    else { console.error(`✖ ${rel}: expected 1 match, found ${n} for:\n    ${e.find.slice(0, 90).replace(/\n/g, '⏎')}`); failed = true; }
  }
  plan.push({ rel, file, raw, out: crlf ? text.replace(/\n/g, '\r\n') : text, applied, skipped });
}
if (failed) { console.error('\nNothing was written. The files differ from what this patch expects (pull the latest code and try again).'); process.exit(1); }

for (const p of plan) {
  if (p.applied === 0) { console.log(`= ${p.rel}: already patched (${p.skipped} edit${p.skipped === 1 ? '' : 's'} skipped)`); continue; }
  if (CHECK) { console.log(`~ ${p.rel}: would apply ${p.applied} edit${p.applied === 1 ? '' : 's'}`); continue; }
  const bak = p.file + '.bak-layout';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, p.raw);
  fs.writeFileSync(p.file, p.out);
  console.log(`✔ ${p.rel}: applied ${p.applied}, skipped ${p.skipped}`);
}
console.log(CHECK ? '\nCheck only, no files changed.' : '\nDone. Run the dashboard tests (npm test in dashboard/) and look at the Dashboard tab.');
