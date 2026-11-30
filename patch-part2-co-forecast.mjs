// patch-part2-co-forecast.mjs   (Part 2 of 5)
// CO forecast in the readings. The CO row of the side panel gets a second line:
//     CO forecast (5 min): 42 ppm            (add ", early warning" when the host says so)
//     CO forecast (5 min): Untrained (Insufficient data)     (no model yet, no number, or the CO sensor is unreliable)
// The host does not send "ml" messages yet (Tier 2), so today every jacket shows "Untrained (Insufficient data)".
// The day the host starts sending them, real values appear with no further change.
//
// Design note: docs/design/s03-6.md says the side panel has at most 8 rows and "the CO forecast joins the CO row",
// so this patch adds NO ninth row. Row ids, row count and the existing tests stay as they are.
//
// Touches the dashboard only. No host, no database, no schema change.
//   edits : dashboard/src/store/reducer.ts, dashboard/src/alerts/readings.ts,
//           dashboard/src/components/SidePanel.tsx, dashboard/src/components/LiveScreen.tsx
//   new   : dashboard/tests/co_forecast.test.tsx
// Safe to run more than once. Backups go to .patch-backups/part2-co-forecast/
// All edits are checked first. If any one does not match, NOTHING is written.
//
// Run from the repository root:   node patch-part2-co-forecast.mjs
// Undo:                           node patch-part2-co-forecast.mjs --revert
// Then check (in dashboard/):     npx tsc --noEmit && npx vitest run

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const TAG = 'part2-co-forecast';
const BACKUP_DIR = join(ROOT, '.patch-backups', TAG);
const REVERT = process.argv.includes('--revert');

// The sources below are written with two stand-ins so this file can hold code that has backticks and dollar-braces:
//   §  = a backtick        ¤{ = dollar-brace
const T = (s) => s.replaceAll('¤{', '${').replaceAll('§', '`');

const EDITS = {
  'dashboard/src/store/reducer.ts': [
    {
      description: 'import MlMsg',
      find: 'AdvisoryMsg, AlertBody, Banners, EpisodeBody, NodeSnap, ReadingMsg,',
      replace: 'AdvisoryMsg, AlertBody, Banners, EpisodeBody, MlMsg, NodeSnap, ReadingMsg,',
    },
    {
      description: 'add the MlInfo type after ReadingDetail',
      find: 'export interface ReadingDetail { posture: ReadingMsg[\'posture\']; stillness_s: number; rssi: number | null; snr: number | null }',
      replace: T(String.raw`export interface ReadingDetail { posture: ReadingMsg['posture']; stillness_s: number; rssi: number | null; snr: number | null }

// Part 2: the latest ml message of a jacket (the CO forecast). Absent until the host sends one; the host has no model yet, so the side panel then says Untrained.
export type MlInfo = Pick<MlMsg, 'forecast_5min_ppm' | 'early_warning' | 'anomaly_unusual' | 'cohb_low' | 'cohb_high'> & { srv_ts: number };`),
    },
    {
      description: 'LiveState: add ml',
      find: '  detail: Record<number, ReadingDetail>;\n  banners: Banners | null;',
      replace: '  detail: Record<number, ReadingDetail>;\n  ml: Record<number, MlInfo>; // Part 2: the CO forecast per jacket\n  banners: Banners | null;',
    },
    {
      description: 'initialState: start with ml empty',
      find: 'advisories: {}, coHistory: {}, detail: {},',
      replace: 'advisories: {}, coHistory: {}, detail: {}, ml: {},',
    },
    {
      description: 'snapshot: a fresh snapshot clears ml',
      find: 'coHistory: m.co_history_30m, detail: {},',
      replace: 'coHistory: m.co_history_30m, detail: {}, ml: {},',
    },
    {
      description: 'store ml messages',
      find: '    default:\n      break; // tick and ml only move lastSeq and lastSrvTs',
      replace: T(String.raw`    case 'ml':
      n.ml = { ...s.ml, [m.node_id]: { forecast_5min_ppm: m.forecast_5min_ppm, early_warning: m.early_warning, anomaly_unusual: m.anomaly_unusual, cohb_low: m.cohb_low, cohb_high: m.cohb_high, srv_ts: m.srv_ts } };
      break;
    default:
      break; // tick only moves lastSeq and lastSrvTs`),
    },
  ],

  'dashboard/src/alerts/readings.ts': [
    {
      description: 'import MlInfo',
      find: "import type { ReadingDetail } from '../store/reducer.ts';",
      replace: "import type { MlInfo, ReadingDetail } from '../store/reducer.ts';",
    },
    {
      description: 'ReadingRow: optional second line',
      find: 'label: string; text: string; tone: Tone }',
      replace: 'label: string; text: string; tone: Tone; sub?: { text: string; tone: Tone } }',
    },
    {
      description: 'readingRows: take the ml info',
      find: 'export function readingRows(n: NodeSnap, now: number | null, d: ReadingDetail | undefined, k: ReadingLimits): ReadingRow[] {',
      replace: 'export function readingRows(n: NodeSnap, now: number | null, d: ReadingDetail | undefined, k: ReadingLimits, ml?: MlInfo): ReadingRow[] {',
    },
    {
      description: 'compute the CO forecast line',
      find: '  const g = n.motion_g === null',
      replace: T(String.raw`  // CO forecast (Part 2; design 3.6: the forecast joins the CO row). No model yet, no number, or an unreliable CO sensor = untrained: never a number.
  const fc = ml?.forecast_5min_ppm;
  let forecast: { text: string; tone: Tone } = { text: 'CO forecast (5 min): Untrained (Insufficient data)', tone: 'grey' };
  if (n.co_validity !== 'UNRELIABLE' && typeof fc === 'number') {
    const v = fc >= k.co_clamp_max_ppm ? §¤{k.co_clamp_max_ppm}+§ : String(Math.round(fc));
    forecast = ml?.early_warning ? { text: §CO forecast (5 min): ¤{v} ppm, early warning§, tone: 'warning' } : { text: §CO forecast (5 min): ¤{v} ppm§, tone: 'neutral' };
  }
  const g = n.motion_g === null`),
    },
    {
      description: 'attach the forecast to the CO row',
      find: "{ id: 'co', label: 'CO', tone: co[0], text: co[1] },",
      replace: "{ id: 'co', label: 'CO', tone: co[0], text: co[1], sub: forecast },",
    },
  ],

  'dashboard/src/components/SidePanel.tsx': [
    {
      description: 'import MlInfo',
      find: "import type { ReadingDetail } from '../store/reducer.ts';",
      replace: "import type { MlInfo, ReadingDetail } from '../store/reducer.ts';",
    },
    {
      description: 'props: ml',
      find: 'node: NodeSnap; now: number | null; detail?: ReadingDetail; k: ReadingLimits;',
      replace: 'node: NodeSnap; now: number | null; detail?: ReadingDetail; ml?: MlInfo; k: ReadingLimits;',
    },
    {
      description: 'component arguments: ml',
      find: '({ node, now, detail, k, advisory, children, embedded = false }: SidePanelProps)',
      replace: '({ node, now, detail, ml, k, advisory, children, embedded = false }: SidePanelProps)',
    },
    {
      description: 'pass ml to the rows',
      find: 'readingRows(node, now, detail, k)',
      replace: 'readingRows(node, now, detail, k, ml)',
    },
    {
      description: 'draw the second line of a row',
      find: '</span>{r.text}',
      replace: T(String.raw`</span>{r.text}
            {r.sub && (
              <span data-testid={§sub-¤{r.id}§} data-tone={r.sub.tone} className={cn('mt-1 block text-base font-medium', r.sub.tone === 'grey' ? 'text-muted' : 'text-fg', r.sub.tone === 'warning' && 'underline decoration-2')}>
                <span aria-hidden="true">{r.sub.tone === 'warning' ? '▲ ' : ''}</span>{r.sub.text}
              </span>
            )}`),
    },
  ],

  'dashboard/src/components/LiveScreen.tsx': [
    {
      description: 'read ml from the live store',
      find: 'const detail = useLive((s) => s.detail), advisories = useLive((s) => s.advisories);',
      replace: 'const detail = useLive((s) => s.detail), advisories = useLive((s) => s.advisories), ml = useLive((s) => s.ml);',
    },
    {
      description: 'give the selected jacket its ml to the side panel',
      find: 'detail={detail[current]} advisory={advisories[current]} k={rl}>',
      replace: 'detail={detail[current]} ml={ml?.[current]} advisory={advisories[current]} k={rl}>',
    },
  ],
};

const TEST = T(String.raw`// @vitest-environment jsdom
// Part 2: the CO forecast in the CO row. The host sends no ml message yet, so "Untrained (Insufficient data)" is the normal text today.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import SidePanel from '../src/components/SidePanel.tsx';
import { readingRows, type ReadingLimits } from '../src/alerts/readings.ts';
import { apply, initialState, type MlInfo } from '../src/store/reducer.ts';
import type { NodeSnap, ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const K: ReadingLimits = { bat_low_pct: 20, bat_warn_pct: 10, co_clamp_max_ppm: 500, mandown_still_s: 30 };
const N = (o: Partial<NodeSnap> = {}): NodeSnap => ({ node_id: 1, alias: 'FF-01', last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0, level: 'NORMAL',
  link_state: 'ok', status2: 0, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null, ...o });
const ML = (o: Partial<MlInfo> = {}): MlInfo => ({ forecast_5min_ppm: 42.4, early_warning: false, anomaly_unusual: false, cohb_low: null, cohb_high: null, srv_ts: 2000, ...o });
const co = (n = N(), ml?: MlInfo) => readingRows(n, 1000, undefined, K, ml).find((r) => r.id === 'co')!;
const UNTRAINED = 'CO forecast (5 min): Untrained (Insufficient data)';
afterEach(cleanup);

describe('CO forecast line (Part 2)', () => {
  it('says Untrained (Insufficient data) when the host sent nothing, and keeps the CO text and the 8 rows as they were', () => {
    const rows = readingRows(N(), 1000, undefined, K);
    expect(rows).toHaveLength(8);
    expect(co().text).toBe('12 ppm');
    expect(co().sub).toEqual({ text: UNTRAINED, tone: 'grey' });
  });
  it('says Untrained when the ml message has no number yet', () => {
    expect(co(N(), ML({ forecast_5min_ppm: null })).sub?.text).toBe(UNTRAINED);
  });
  it('shows the forecast in ppm, rounded, once the host sends one', () => {
    expect(co(N(), ML()).sub).toEqual({ text: 'CO forecast (5 min): 42 ppm', tone: 'neutral' });
  });
  it('an early warning is a warning tone with the words, not colour alone', () => {
    expect(co(N(), ML({ early_warning: true })).sub).toEqual({ text: 'CO forecast (5 min): 42 ppm, early warning', tone: 'warning' });
  });
  it('a forecast above the clamp reads 500+', () => {
    expect(co(N(), ML({ forecast_5min_ppm: 730 })).sub?.text).toBe('CO forecast (5 min): 500+ ppm');
  });
  it('an unreliable CO sensor never shows a forecast number', () => {
    const r = co(N({ co_validity: 'UNRELIABLE', co_reason: 'co_range' }), ML());
    expect(r.sub?.text).toBe(UNTRAINED); expect(r.sub?.text).not.toMatch(/\d/); expect(r.text).toBe('low confidence: CO sensor out of range');
  });
});

describe('ml message in the reducer (Part 2)', () => {
  const ml = (o: Record<string, unknown> = {}) => ({ v: 1, type: 'ml', srv_seq: 1, srv_ts: 2000, node_id: 1, forecast_5min_ppm: 42.4, early_warning: true, anomaly_unusual: false, cohb_low: null, cohb_high: null, ...o }) as unknown as ServerMessage;
  const start = () => apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state;
  it('starts empty, stores the message per jacket and moves the sequence on', () => {
    const s0 = start(); expect(s0.ml).toEqual({});
    const r = apply(s0, ml()); expect(r.resync).toBe(false); expect(r.state.lastSeq).toBe(1);
    expect(r.state.ml[1]).toEqual({ forecast_5min_ppm: 42.4, early_warning: true, anomaly_unusual: false, cohb_low: null, cohb_high: null, srv_ts: 2000 });
  });
  it('a newer ml message replaces the older one, and a fresh snapshot clears them', () => {
    const a = apply(start(), ml()).state; const b = apply(a, ml({ srv_seq: 2, forecast_5min_ppm: null, early_warning: false })).state;
    expect(b.ml[1].forecast_5min_ppm).toBeNull();
    expect(apply(b, snapshot() as unknown as ServerMessage).state.ml).toEqual({});
  });
  it('an ml message with a gap in srv_seq still asks for a resync', () => { expect(apply(start(), ml({ srv_seq: 5 })).resync).toBe(true); });
});

describe('side panel shows the forecast under the CO value (Part 2)', () => {
  it('Untrained without ml, the number with ml, and no extra row is added', () => {
    const { rerender } = render(<SidePanel node={N()} now={1000} k={K} />);
    expect(screen.getByTestId('sub-co').textContent).toContain(UNTRAINED);
    expect(screen.getByTestId('row-co').textContent).toContain('12 ppm');
    expect(screen.getByTestId('side').querySelectorAll('[data-testid^="row-"]')).toHaveLength(8);
    rerender(<SidePanel node={N()} now={1000} k={K} ml={ML({ early_warning: true })} />);
    expect(screen.getByTestId('sub-co').textContent).toContain('CO forecast (5 min): 42 ppm, early warning');
    expect(screen.getByTestId('sub-co').getAttribute('data-tone')).toBe('warning');
    expect(screen.getByTestId('side').querySelectorAll('[data-testid^="row-"]')).toHaveLength(8);
  });
});
`);

const NEW_FILES = { 'dashboard/tests/co_forecast.test.tsx': TEST };

// ---------------------------------------------------------------------------------------------------------------
const rel = (p) => join(ROOT, p);
const backupOf = (p) => join(BACKUP_DIR, p);

function revert() {
  for (const p of Object.keys(EDITS)) {
    if (existsSync(backupOf(p))) { copyFileSync(backupOf(p), rel(p)); console.log('[revert] restored ' + p); }
    else console.log('[skip] no backup for ' + p + ' (nothing to restore)');
  }
  for (const p of Object.keys(NEW_FILES)) if (existsSync(rel(p))) { rmSync(rel(p)); console.log('[revert] removed ' + p); }
}

// Phase 1: work out every edit in memory. Nothing is written yet.
function plan() {
  const out = []; let problems = 0;
  for (const [p, edits] of Object.entries(EDITS)) {
    if (!existsSync(rel(p))) { console.error('[FAIL] ' + p + ': file not found. Run this from the repository root.'); problems++; continue; }
    let text = readFileSync(rel(p), 'utf8');
    const crlf = text.includes('\r\n'); if (crlf) text = text.replace(/\r\n/g, '\n'); // Windows checkouts
    const before = text; let bad = false;
    for (const { description, find, replace } of edits) {
      if (text.includes(replace)) { console.log('[ok] ' + p + ': already applied (' + description + ')'); continue; }
      const n = text.split(find).length - 1;
      if (n !== 1) { console.error('[FAIL] ' + p + ': "' + description + '" found ' + n + ' times (expected 1). The file differs from what this script expects.'); problems++; bad = true; break; }
      text = text.replace(find, () => replace); console.log('[patch] ' + p + ': ' + description);
    }
    if (!bad && text !== before) out.push({ p, text: crlf ? text.replace(/\n/g, '\r\n') : text });
  }
  return { out, problems };
}

if (REVERT) { revert(); process.exit(0); }
if (!existsSync(rel('dashboard/src/store/reducer.ts'))) { console.error('Run this from the repository root (the folder that holds "dashboard").'); process.exit(1); }

const { out, problems } = plan();
if (problems > 0) { console.error('\nStopped: ' + problems + ' problem(s) above. NOTHING was written. Send me the [FAIL] lines.'); process.exit(1); }

// Phase 2: back up, then write.
for (const { p, text } of out) {
  if (!existsSync(backupOf(p))) { mkdirSync(dirname(backupOf(p)), { recursive: true }); copyFileSync(rel(p), backupOf(p)); console.log('[backup] ' + p); }
  writeFileSync(rel(p), text, 'utf8');
}
for (const [p, content] of Object.entries(NEW_FILES)) {
  if (existsSync(rel(p))) {
    if (readFileSync(rel(p), 'utf8').replace(/\r\n/g, '\n') === content) { console.log('[ok] ' + p + ': already there'); continue; }
    mkdirSync(dirname(backupOf(p)), { recursive: true }); copyFileSync(rel(p), backupOf(p)); console.log('[backup] ' + p + ' (existing file differs, replaced)');
  }
  mkdirSync(dirname(rel(p)), { recursive: true }); writeFileSync(rel(p), content, 'utf8'); console.log('[new] ' + p);
}
console.log('\nDone. Next, in dashboard/:  npx tsc --noEmit && npx vitest run');
