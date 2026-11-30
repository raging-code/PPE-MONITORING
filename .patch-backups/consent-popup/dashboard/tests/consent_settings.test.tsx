// @vitest-environment jsdom
// Part 3: the consent form in Settings. Accept ticks the consent box of the Add firefighter form, Decline blocks saving.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import TopStrip from '../src/components/TopStrip.tsx';
import { CONSENT_FORM_VERSION, CONSENT_PARAGRAPHS, CONSENT_TITLE } from '../src/lib/consentText.ts';
import { liveStore } from '../src/store/live.ts';
import { wearerStore } from '../src/store/wearers.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const ROW = { firefighter_id: 1, alias: 'FFR-01', full_name: 'Sam Example', sex: null, age_years: 34, height_cm: 180, weight_kg: 82.5, resting_hr: 58, max_hr: null, smoker: false, years_service: null, consent_ts: 1, consent_form_version: 'v1', active: true, node_id: null as number | null };
type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
function host() {
  const calls: Call[] = []; let list = [ROW];
  const reply = (status: number, b: unknown) => ({ status, json: async () => b }) as unknown as Response;
  const fetchFn = (async (url: string, init: RequestInit) => {
    const method = String(init.method), body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : undefined;
    calls.push({ url, method, body });
    if (url === '/api/firefighters' && method === 'GET') return reply(200, list);
    if (url === '/api/firefighters' && method === 'POST') { list = [...list, { ...ROW, firefighter_id: 2, alias: 'FFR-02', full_name: String(body?.full_name) }]; return reply(200, { firefighter_id: 2, alias: 'FFR-02' }); }
    return reply(500, {});
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}
const live = () => liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);
beforeEach(() => { window.sessionStorage.clear(); window.sessionStorage.setItem('ppe_token', 't'); wearerStore.setState({ byNode: {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const open = async (h: ReturnType<typeof host>) => { live(); render(<TopStrip fetchFn={h.fetchFn} />); fireEvent.click(screen.getByRole('button', { name: 'Settings' })); await screen.findByRole('region', { name: 'Settings' }); await screen.findByText('Sam Example'); };
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillProfile = () => { type('Full name', 'Pat Other'); type('Age (years)', '40'); type('Height (cm)', '170'); type('Weight (kg)', '70'); type('Resting heart rate (bpm)', '60'); type('Smoker', 'no'); };
const status = () => screen.getByTestId('consent-status');

describe('consent form in Settings (Part 3)', () => {
  it('shows the consent text and the two choices without opening Add firefighter', async () => {
    await open(host());
    const box = screen.getByRole('region', { name: 'Consent form text' });
    expect(within(box).getByText(CONSENT_TITLE)).not.toBeNull();
    for (const p of CONSENT_PARAGRAPHS) expect(within(box).getByText(p)).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Accept' })).not.toBeNull(); expect(screen.getByRole('button', { name: 'Decline' })).not.toBeNull();
    expect(status().getAttribute('data-choice')).toBe('none');
    expect(screen.queryByRole('form', { name: 'New firefighter' })).toBeNull();
  });
  it('Accept ticks the consent box and fills the form version, and the witness is still needed', async () => {
    const h = host(); await open(h);
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(status().getAttribute('data-choice')).toBe('accepted'); expect(screen.getByRole('button', { name: 'Accept' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    expect((screen.getByLabelText(/Consent given/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Consent form version') as HTMLInputElement).value).toBe(CONSENT_FORM_VERSION);
    fillProfile(); fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' }));
    expect((await screen.findByRole('alert')).textContent).toContain('witness'); expect(h.calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });
  it('Accept does not overwrite a form version already typed', async () => {
    await open(host()); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' })); type('Consent form version', 'v9');
    fireEvent.click(screen.getByRole('button', { name: 'Accept' })); expect((screen.getByLabelText('Consent form version') as HTMLInputElement).value).toBe('v9');
  });
  it('Decline unticks the box and blocks saving, even with every field filled', async () => {
    const h = host(); await open(h); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    fillProfile(); type('Witness name', 'Witness One'); fireEvent.click(screen.getByLabelText(/Consent given/));
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    expect(status().getAttribute('data-choice')).toBe('declined'); expect((screen.getByLabelText(/Consent given/) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Consent was declined'); expect(h.calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });
  it('after a Decline, Accept lets the profile save with the consent record, and the answer is cleared afterwards', async () => {
    const h = host(); await open(h); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    fillProfile(); type('Witness name', 'Witness One'); fireEvent.click(screen.getByRole('button', { name: 'Decline' })); fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save firefighter' }));
    expect(await screen.findByText('Saved as FFR-02.')).not.toBeNull();
    const post = h.calls.find((c) => c.method === 'POST'); expect(post?.body).toMatchObject({ full_name: 'Pat Other', consent: true, consent_form_version: CONSENT_FORM_VERSION, consent_witness: 'Witness One' });
    expect(status().getAttribute('data-choice')).toBe('none');
  });
  it('ticking the box by hand clears a Decline', async () => {
    await open(host()); fireEvent.click(screen.getByRole('button', { name: 'Add firefighter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decline' })); expect(status().getAttribute('data-choice')).toBe('declined');
    fireEvent.click(screen.getByLabelText(/Consent given/)); expect(status().getAttribute('data-choice')).toBe('accepted');
  });
});
