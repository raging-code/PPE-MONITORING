// @vitest-environment jsdom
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
    const panel = await open(host()); const tr = (await within(panel).findByRole('cell', { name: 'FFR-03' })).closest('tr') as HTMLElement;
    expect(within(tr).getAllByText('—')).toHaveLength(6); expect(within(tr).getByText('Active')).not.toBeNull();
  });
  it('says what is still required and saves a profile that holds only the consent record', async () => {
    const h = host(); await open(h); await screen.findByRole('cell', { name: 'FFR-03' }); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    expect(screen.getByText(/optional except the consent tick/)).not.toBeNull();
    fireEvent.click(screen.getByLabelText(/Consent given/)); type('Consent form version', 'v1'); type('Witness name', 'Witness One');
    fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' }));
    expect((await screen.findByRole('status')).textContent).toBe('Saved as FFR-04.');
    expect(h.calls.find((c) => c.method === 'POST')?.body).toEqual({ ...NO_VALUES, consent: true, consent_form_version: 'v1', consent_witness: 'Witness One', consent_date: localToday() });
  });
  it('still sends nothing without the consent tick, and still checks a typed value', async () => {
    const h = host(); await open(h); await screen.findByRole('cell', { name: 'FFR-03' }); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' })); expect((await screen.findByRole('alert')).textContent).toContain('Tick the consent box');
    type('Age (years)', '99'); fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' })); expect((await screen.findByRole('alert')).textContent).toBe('Age must be 16 to 80.');
    expect(h.calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });
});
