// patch-part4b-dashboard-optional-profile.mjs   (Part 4b of 5)
// DASHBOARD SIDE of "everything in Add firefighter is optional". Needs Part 4a (host) applied first.
//
// Add firefighter : only the consent tick, the consent form version and the witness are needed. Name, age, height, weight, resting heart rate and smoker
//                   can be left empty (the host stores them as "not given"). A value that is typed is still checked against its range.
//                   Maximum heart rate must be above the resting heart rate only when both are typed.
// The list        : an empty value shows as "—" (name, age, weight, rest HR, smoker). A person with no name is still listed by alias (FFR-03).
// Edit            : the form starts empty for a value that was never given. Emptying a field and saving CLEARS it at the host. The smoker choice gets "Not given".
// A short line at the top of the Add form says what is still required.
//
//   edits : dashboard/src/api/firefighters.ts, dashboard/src/components/SettingsPanel.tsx
//           dashboard/tests/{firefighters_logic.test.ts, firefighter_edit.test.tsx, settings_ui.test.tsx}   (the tests that said "name, height, weight, smoker are required")
//   new   : dashboard/tests/optional_profile.test.tsx
// Dashboard only. No host, no database.
// Safe to run more than once. Backups go to .patch-backups/part4b-dashboard-optional-profile/
// All edits are checked first. If any one does not match, NOTHING is written.
//
// Run from the repository root:   node patch-part4b-dashboard-optional-profile.mjs
// Undo:                           node patch-part4b-dashboard-optional-profile.mjs --revert
// Then check (in dashboard/):     npx tsc --noEmit && npx vitest run

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const TAG = 'part4b-dashboard-optional-profile';
const BACKUP_DIR = join(ROOT, '.patch-backups', TAG);
const REVERT = process.argv.includes('--revert');
const S = String.raw;

const EDITS = {
  'dashboard/src/api/firefighters.ts': [
    {
      description: 'FirefighterRow: the profile values can be null (not given)',
      find: S`alias: string; full_name: string; sex: Sex | null; age_years: number; height_cm: number; weight_kg: number; resting_hr: number; max_hr: number | null;
  smoker: boolean;`,
      replace: S`alias: string; full_name: string | null; sex: Sex | null; age_years: number | null; height_cm: number | null; weight_kg: number | null; resting_hr: number | null; max_hr: number | null;
  smoker: boolean | null;`,
    },
    {
      description: 'AddBody: the profile values can be null',
      find: S`  full_name: string; sex: Sex | null; age_years: number; height_cm: number; weight_kg: number; resting_hr: number; max_hr: number | null; smoker: boolean; years_service: number | null;
  consent: boolean;`,
      replace: S`  full_name: string | null; sex: Sex | null; age_years: number | null; height_cm: number | null; weight_kg: number | null; resting_hr: number | null; max_hr: number | null; smoker: boolean | null; years_service: number | null;
  consent: boolean;`,
    },
    {
      description: 'EditBody: a value can be cleared with null',
      find: S`Partial<{ full_name: string; sex: Sex | null; age_years: number; height_cm: number; weight_kg: number; resting_hr: number; max_hr: number | null; smoker: boolean; years_service: number | null }>`,
      replace: S`Partial<{ full_name: string | null; sex: Sex | null; age_years: number | null; height_cm: number | null; weight_kg: number | null; resting_hr: number | null; max_hr: number | null; smoker: boolean | null; years_service: number | null }>`,
    },
    {
      description: 'checkForm: a blank name is allowed',
      find: S`  const name = f.name.trim(), form = f.formVersion.trim(), witness = f.witness.trim();
  if (!name) return { error: 'Full name is required.' };
`,
      replace: S`  const name = f.name.trim(), form = f.formVersion.trim(), witness = f.witness.trim();
`,
    },
    {
      description: 'checkForm: age, height, weight, resting heart rate and smoker are optional',
      find: S`  const age = num('Age', f.age, RANGES.age, true, true), height = num('Height', f.height, RANGES.height, true, true), weight = num('Weight', f.weight, RANGES.weight, false, true);
  const rhr = num('Resting heart rate', f.restingHr, RANGES.restingHr, true, true), mhr = num('Maximum heart rate', f.maxHr, RANGES.maxHr, true, false), ys = num('Years of service', f.years, RANGES.years, false, false);
  for (const n of [age, height, weight, rhr, mhr, ys]) if ('error' in n) return { error: n.error };
  if (f.smoker === '') return { error: 'Say whether the firefighter smokes.' };
  const a = age as { value: number }, h = height as { value: number }, w = weight as { value: number }, r = rhr as { value: number }, m = mhr as { value: number | null }, y = ys as { value: number | null };
  if (m.value !== null && m.value <= r.value) return { error: 'Maximum heart rate must be above the resting heart rate.' };
  if (!f.consent)`,
      replace: S`  const age = num('Age', f.age, RANGES.age, true, false), height = num('Height', f.height, RANGES.height, true, false), weight = num('Weight', f.weight, RANGES.weight, false, false);
  const rhr = num('Resting heart rate', f.restingHr, RANGES.restingHr, true, false), mhr = num('Maximum heart rate', f.maxHr, RANGES.maxHr, true, false), ys = num('Years of service', f.years, RANGES.years, false, false);
  for (const n of [age, height, weight, rhr, mhr, ys]) if ('error' in n) return { error: n.error };
  const a = age as { value: number | null }, h = height as { value: number | null }, w = weight as { value: number | null }, r = rhr as { value: number | null }, m = mhr as { value: number | null }, y = ys as { value: number | null };
  if (m.value !== null && r.value !== null && m.value <= r.value) return { error: 'Maximum heart rate must be above the resting heart rate.' };
  if (!f.consent)`,
    },
    {
      description: 'checkForm: the body sends null for a blank name and an unanswered smoker',
      find: S`return { body: { full_name: name, sex: f.sex === '' ? null : f.sex, age_years: a.value, height_cm: h.value, weight_kg: w.value, resting_hr: r.value, max_hr: m.value, smoker: f.smoker === 'yes', years_service: y.value,`,
      replace: S`return { body: { full_name: name === '' ? null : name, sex: f.sex === '' ? null : f.sex, age_years: a.value, height_cm: h.value, weight_kg: w.value, resting_hr: r.value, max_hr: m.value, smoker: f.smoker === '' ? null : f.smoker === 'yes', years_service: y.value,`,
    },
    {
      description: 'EditForm: smoker can be empty',
      find: S`sex: '' | Sex; smoker: 'yes' | 'no'; years: string }`,
      replace: S`sex: '' | Sex; smoker: '' | 'yes' | 'no'; years: string }`,
    },
    {
      description: 'editFormOf: a value that was never given starts empty',
      find: S`({ name: r.full_name, age: String(r.age_years), height: String(r.height_cm), weight: String(r.weight_kg), restingHr: String(r.resting_hr),`,
      replace: S`({ name: r.full_name ?? '', age: r.age_years === null ? '' : String(r.age_years), height: r.height_cm === null ? '' : String(r.height_cm), weight: r.weight_kg === null ? '' : String(r.weight_kg), restingHr: r.resting_hr === null ? '' : String(r.resting_hr),`,
    },
    {
      description: 'editFormOf: smoker not given starts empty',
      find: S`smoker: r.smoker ? 'yes' : 'no', years:`,
      replace: S`smoker: r.smoker === null ? '' : r.smoker ? 'yes' : 'no', years:`,
    },
    {
      description: 'checkEdit: a blank name clears the name',
      find: S`  const name = f.name.trim();
  if (!name) return { error: 'Full name is required.' };
`,
      replace: S`  const name = f.name.trim();
`,
    },
    {
      description: 'checkEdit: every value can be cleared; only what differs is sent',
      find: S`  const age = num('Age', f.age, RANGES.age, true, true), height = num('Height', f.height, RANGES.height, true, true), weight = num('Weight', f.weight, RANGES.weight, false, true);
  const rhr = num('Resting heart rate', f.restingHr, RANGES.restingHr, true, true), mhr = num('Maximum heart rate', f.maxHr, RANGES.maxHr, true, false), ys = num('Years of service', f.years, RANGES.years, false, false);
  for (const n of [age, height, weight, rhr, mhr, ys]) if ('error' in n) return { error: n.error };
  const a = age as { value: number }, h = height as { value: number }, w = weight as { value: number }, r = rhr as { value: number }, m = mhr as { value: number | null }, y = ys as { value: number | null };
  if (m.value !== null && m.value <= r.value) return { error: 'Maximum heart rate must be above the resting heart rate.' };
  const body: EditBody = { firefighter_id: row.firefighter_id }, sex = f.sex === '' ? null : f.sex, smoker = f.smoker === 'yes';
  if (name !== row.full_name) body.full_name = name;`,
      replace: S`  const age = num('Age', f.age, RANGES.age, true, false), height = num('Height', f.height, RANGES.height, true, false), weight = num('Weight', f.weight, RANGES.weight, false, false);
  const rhr = num('Resting heart rate', f.restingHr, RANGES.restingHr, true, false), mhr = num('Maximum heart rate', f.maxHr, RANGES.maxHr, true, false), ys = num('Years of service', f.years, RANGES.years, false, false);
  for (const n of [age, height, weight, rhr, mhr, ys]) if ('error' in n) return { error: n.error };
  const a = age as { value: number | null }, h = height as { value: number | null }, w = weight as { value: number | null }, r = rhr as { value: number | null }, m = mhr as { value: number | null }, y = ys as { value: number | null };
  if (m.value !== null && r.value !== null && m.value <= r.value) return { error: 'Maximum heart rate must be above the resting heart rate.' };
  const body: EditBody = { firefighter_id: row.firefighter_id }, sex = f.sex === '' ? null : f.sex, smoker = f.smoker === '' ? null : f.smoker === 'yes';
  const nm = name === '' ? null : name;      // Part 4b: a blank name clears the name
  if (nm !== row.full_name) body.full_name = nm;`,
    },
  ],

  'dashboard/src/components/SettingsPanel.tsx': [
    {
      description: 'table: an empty name shows a dash',
      find: S`<td>{r.full_name}</td>`,
      replace: S`<td>{r.full_name ?? '—'}</td>`,
    },
    {
      description: 'table: empty age, weight, resting heart rate and smoker show a dash',
      find: S`<td>{r.age_years}</td><td>{r.weight_kg}</td><td>{r.resting_hr}</td><td>{r.smoker ? 'Yes' : 'No'}</td>`,
      replace: S`<td>{r.age_years ?? '—'}</td><td>{r.weight_kg ?? '—'}</td><td>{r.resting_hr ?? '—'}</td><td>{r.smoker === null ? '—' : r.smoker ? 'Yes' : 'No'}</td>`,
    },
    {
      description: 'jacket choice: a person with no name is listed by alias only',
      find: S`>{r.alias} {r.full_name}</option>`,
      replace: S`>{r.full_name ? r.alias + ' ' + r.full_name : r.alias}</option>`,
    },
    {
      description: 'Edit form: smoker can be left as Not given',
      find: S`value={editing.form.smoker} onChange={(e) => setEdit('smoker', e.target.value as EditForm['smoker'])}><option value="no">`,
      replace: S`value={editing.form.smoker} onChange={(e) => setEdit('smoker', e.target.value as EditForm['smoker'])}><option value="">Not given</option><option value="no">`,
    },
    {
      description: 'Add form: smoker can be left as Not given',
      find: S`value={form.smoker} onChange={(e) => set('smoker', e.target.value as Form['smoker'])}><option value="">Choose</option>`,
      replace: S`value={form.smoker} onChange={(e) => set('smoker', e.target.value as Form['smoker'])}><option value="">Not given</option>`,
    },
    {
      description: 'Add form: one line says what is still required',
      find: S`aria-label="New firefighter">`,
      replace: S`aria-label="New firefighter">
                  <p className="md:col-span-3">Everything here is optional except the consent tick, the consent form version and the witness name.</p>`,
    },
  ],

  // ---- tests that said the old rule ----
  'dashboard/tests/firefighters_logic.test.ts': [
    { description: 'a blank name is no longer refused', find: S`[{ name: '' }, 'Full name is required.'], `, replace: '' },
    { description: 'a blank height is no longer refused', find: S`[{ height: '' }, 'Height is required.'], `, replace: '' },
    { description: 'an unanswered smoker is no longer refused', find: S`[{ smoker: '' as const }, 'Say whether the firefighter smokes.'], `, replace: '' },
  ],
  'dashboard/tests/firefighter_edit.test.tsx': [
    { description: 'a blank name in the edit form is no longer refused', find: S`    expect(e({ name: ' ' })).toEqual({ error: 'Full name is required.' });
`, replace: '' },
    { description: 'a blank weight in the edit form is no longer refused', find: S`    expect(e({ weight: '' })).toEqual({ error: 'Weight is required.' });
`, replace: '' },
  ],
  'dashboard/tests/settings_ui.test.tsx': [
    {
      description: 'an empty form now stops at the consent tick, not at the name',
      find: S`expect((await screen.findByRole('alert')).textContent).toBe('Full name is required.');`,
      replace: S`expect((await screen.findByRole('alert')).textContent).toBe('Tick the consent box: a profile is saved only with consent.');`,
    },
  ],
};

// ---------------------------------------------------------------------------------------------------------------
const TEST_TSX = S`// @vitest-environment jsdom
// Requirements: REQ-API-002
// Part 4b: everything in Add firefighter is optional except the consent tick, the form version and the witness. Empty values show as a dash, and Edit can clear a value.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import TopStrip from '../src/components/TopStrip.tsx';
import { localToday } from '../src/components/SettingsPanel.tsx';
import { checkEdit, checkForm, editFormOf, emptyForm, type FirefighterRow } from '../src/api/firefighters.ts';
import { liveStore } from '../src/store/live.ts';
import { wearerStore } from '../src/store/wearers.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const TODAY = '2026-11-28';
const CONSENT_ONLY = { ...emptyForm(TODAY), consent: true, formVersion: 'v1', witness: 'Witness One' };
const NO_VALUES = { full_name: null, sex: null, age_years: null, height_cm: null, weight_kg: null, resting_hr: null, max_hr: null, smoker: null, years_service: null };
const FULL: FirefighterRow = { firefighter_id: 1, alias: 'FFR-01', full_name: 'Sam Example', sex: null, age_years: 34, height_cm: 180, weight_kg: 82.5, resting_hr: 58, max_hr: null, smoker: false, years_service: null,
  consent_ts: 1, consent_form_version: 'v1', active: true, node_id: null, consent_withdrawn_ts: null };
const EMPTY: FirefighterRow = { ...FULL, firefighter_id: 3, alias: 'FFR-03', ...NO_VALUES };

describe('checkForm with optional values', () => {
  it('accepts a form that holds only the consent record and sends null for everything else', () => {
    expect(checkForm(CONSENT_ONLY, TODAY)).toEqual({ body: { ...NO_VALUES, consent: true, consent_form_version: 'v1', consent_witness: 'Witness One', consent_date: TODAY } });
  });
  it('treats a blank name as not given and keeps a typed name trimmed', () => {
    expect(checkForm({ ...CONSENT_ONLY, name: '   ' }, TODAY)).toMatchObject({ body: { full_name: null } });
    expect(checkForm({ ...CONSENT_ONLY, name: ' Sam ' }, TODAY)).toMatchObject({ body: { full_name: 'Sam' } });
  });
  it.each([
    [{ consent: false }, 'Tick the consent box: a profile is saved only with consent.'], [{ formVersion: ' ' }, 'The consent form version is required.'], [{ witness: '' }, 'The consent witness is required.'],
    [{ age: '99' }, 'Age must be 16 to 80.'], [{ height: '50' }, 'Height must be 120 to 230.'], [{ weight: 'abc' }, 'Weight must be a number.'], [{ restingHr: '20' }, 'Resting heart rate must be 30 to 120.'],
    [{ maxHr: '100', restingHr: '110' }, 'Maximum heart rate must be above the resting heart rate.'],
  ])('still refuses %j with one sentence', (over, sentence) => { expect(checkForm({ ...CONSENT_ONLY, ...over }, TODAY)).toEqual({ error: sentence }); });
  it('compares the maximum with the resting heart rate only when both are typed', () => {
    expect(checkForm({ ...CONSENT_ONLY, maxHr: '150' }, TODAY)).toMatchObject({ body: { max_hr: 150, resting_hr: null } });
    expect(checkForm({ ...CONSENT_ONLY, smoker: 'yes' }, TODAY)).toMatchObject({ body: { smoker: true } });
  });
});

describe('checkEdit with optional values', () => {
  it('starts empty for a value that was never given, and an untouched form has nothing to send', () => {
    expect(editFormOf(EMPTY)).toEqual({ name: '', age: '', height: '', weight: '', restingHr: '', maxHr: '', sex: '', smoker: '', years: '' });
    expect(checkEdit(editFormOf(EMPTY), EMPTY)).toEqual({ error: 'Nothing was changed.' });
  });
  it('emptying a field clears it with null and sends only what differs', () => {
    const f = { ...editFormOf(FULL), name: ' ', age: '', weight: '', smoker: '' as const };
    expect(checkEdit(f, FULL)).toEqual({ body: { firefighter_id: 1, full_name: null, age_years: null, weight_kg: null, smoker: null } });
  });
  it('fills a value that was empty, and still checks the range', () => {
    expect(checkEdit({ ...editFormOf(EMPTY), age: '40' }, EMPTY)).toEqual({ body: { firefighter_id: 3, age_years: 40 } });
    expect(checkEdit({ ...editFormOf(EMPTY), age: '99' }, EMPTY)).toEqual({ error: 'Age must be 16 to 80.' });
    expect(checkEdit({ ...editFormOf(EMPTY), maxHr: '120' }, EMPTY)).toEqual({ body: { firefighter_id: 3, max_hr: 120 } });
  });
});

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
function host() {
  const calls: Call[] = []; let list: Array<Record<string, unknown>> = [EMPTY as unknown as Record<string, unknown>];
  const reply = (status: number, b: unknown) => ({ status, json: async () => b }) as unknown as Response;
  const fetchFn = (async (url: string, init: RequestInit) => {
    const method = String(init.method), body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : undefined; calls.push({ url, method, body });
    if (url === '/api/firefighters' && method === 'GET') return reply(200, list);
    if (url === '/api/firefighters' && method === 'POST') { list = [...list, { ...(EMPTY as unknown as Record<string, unknown>), firefighter_id: 4, alias: 'FFR-04' }]; return reply(200, { firefighter_id: 4, alias: 'FFR-04' }); }
    return reply(500, {});
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}
const live = () => liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);
beforeEach(() => { window.sessionStorage.clear(); window.sessionStorage.setItem('ppe_token', 't'); wearerStore.setState({ byNode: {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const open = async (h: ReturnType<typeof host>) => { live(); render(<TopStrip fetchFn={h.fetchFn} />); fireEvent.click(screen.getByRole('button', { name: 'Settings' })); return screen.findByRole('region', { name: 'Settings' }); };
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('Settings with optional values', () => {
  it('lists a person with no profile values by alias, with a dash for each empty value, and does not break', async () => {
    const panel = await open(host()); const tr = (await within(panel).findByText('FFR-03')).closest('tr') as HTMLElement;
    expect(within(tr).getAllByText('—')).toHaveLength(6); expect(within(tr).getByText('Active')).not.toBeNull();
  });
  it('says what is still required and saves a profile that holds only the consent record', async () => {
    const h = host(); await open(h); await screen.findByText('FFR-03'); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    expect(screen.getByText(/optional except the consent tick/)).not.toBeNull();
    fireEvent.click(screen.getByLabelText(/Consent given/)); type('Consent form version', 'v1'); type('Witness name', 'Witness One');
    fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' }));
    expect((await screen.findByRole('status')).textContent).toBe('Saved as FFR-04.');
    expect(h.calls.find((c) => c.method === 'POST')?.body).toEqual({ ...NO_VALUES, consent: true, consent_form_version: 'v1', consent_witness: 'Witness One', consent_date: localToday() });
  });
  it('still sends nothing without the consent tick, and still checks a typed value', async () => {
    const h = host(); await open(h); await screen.findByText('FFR-03'); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' })); expect((await screen.findByRole('alert')).textContent).toContain('Tick the consent box');
    type('Age (years)', '99'); fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' })); expect((await screen.findByRole('alert')).textContent).toBe('Age must be 16 to 80.');
    expect(h.calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });
});
`;

const NEW_FILES = { 'dashboard/tests/optional_profile.test.tsx': TEST_TSX };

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
      // Applied = the replacement is there and the original is gone. (When the replacement CONTAINS the original, its presence alone proves it.)
      if (replace !== '' && text.includes(replace) && (replace.includes(find) || !text.includes(find))) { console.log('[ok] ' + p + ': already applied (' + description + ')'); continue; }
      const n = text.split(find).length - 1;
      if (n !== 1) {
        if (replace === '' && n === 0) { console.log('[ok] ' + p + ': already applied (' + description + ')'); continue; }
        console.error('[FAIL] ' + p + ': "' + description + '" found ' + n + ' times (expected 1). The file differs from what this script expects.'); problems++; bad = true; break;
      }
      text = text.replace(find, () => replace); console.log('[patch] ' + p + ': ' + description);
    }
    if (!bad && text !== before) out.push({ p, text: crlf ? text.replace(/\n/g, '\r\n') : text });
  }
  return { out, problems };
}

if (REVERT) { revert(); process.exit(0); }
if (!existsSync(rel('dashboard/src/api/firefighters.ts'))) { console.error('Run this from the repository root (the folder that holds "dashboard").'); process.exit(1); }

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
console.log('\nDone. In dashboard/:  npx tsc --noEmit && npx vitest run');
