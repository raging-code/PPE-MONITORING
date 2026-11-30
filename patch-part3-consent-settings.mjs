// patch-part3-consent-settings.mjs   (Part 3 of 5)
// Consent form inside Settings. A new "Consent form" row (above "Add firefighter") shows the consent text, so it can be read at any time,
// with two choices: Accept and Decline.
//   Accept  -> the consent box of the Add firefighter form is ticked and the consent form version is filled in (if it was empty).
//              The witness name is still typed by the operator: it is part of the proof of consent.
//   Decline -> the box is unticked and saving a new firefighter is blocked ("Consent was declined ...") until someone accepts.
// The answer belongs to the firefighter being added next. It is cleared when that profile is saved.
// Ticking the existing box by hand still works and clears a Decline.
//
// THE CONSENT TEXT IS A PLACEHOLDER. Edit dashboard/src/lib/consentText.ts (one file) with your real form and its version.
//
// Dashboard only. No host, no database, no schema change.
//   edits : dashboard/src/components/SettingsPanel.tsx
//   new   : dashboard/src/lib/consentText.ts, dashboard/src/components/ConsentForm.tsx, dashboard/tests/consent_settings.test.tsx
// Safe to run more than once. Backups go to .patch-backups/part3-consent-settings/
// All edits are checked first. If any one does not match, NOTHING is written.
//
// Run from the repository root:   node patch-part3-consent-settings.mjs
// Undo:                           node patch-part3-consent-settings.mjs --revert
// Then check (in dashboard/):     npx tsc --noEmit && npx vitest run

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const TAG = 'part3-consent-settings';
const BACKUP_DIR = join(ROOT, '.patch-backups', TAG);
const REVERT = process.argv.includes('--revert');

// The sources below are written with two stand-ins so this file can hold code that has backticks and dollar-braces:
//   §  = a backtick        ¤{ = dollar-brace
const T = (s) => s.replaceAll('¤{', '${').replaceAll('§', '`');

const EDITS = {
  'dashboard/src/components/SettingsPanel.tsx': [
    {
      description: 'import ConsentForm and the form version',
      find: "import { setWearers } from '../store/wearers.ts';",
      replace: "import { setWearers } from '../store/wearers.ts';\nimport ConsentForm from './ConsentForm.tsx'; // part 3: the consent form in Settings\nimport { CONSENT_FORM_VERSION } from '../lib/consentText.ts';",
    },
    {
      description: 'declined state, Accept and Decline handlers',
      find: '  function set<K extends keyof Form>(k: K, v: Form[K]) { setForm((f) => ({ ...f, [k]: v })); }',
      replace: T(String.raw`  function set<K extends keyof Form>(k: K, v: Form[K]) { setForm((f) => ({ ...f, [k]: v })); }
  // Part 3: Accept ticks the consent box and fills the form version (the witness stays the operator's to type); Decline unticks it and blocks saving.
  const [declined, setDeclined] = useState(false);
  const acceptConsent = () => { setDeclined(false); setFormError(null); setForm((f) => ({ ...f, consent: true, formVersion: f.formVersion.trim() === '' ? CONSENT_FORM_VERSION : f.formVersion })); };
  const declineConsent = () => { setDeclined(true); setFormError(null); setForm((f) => ({ ...f, consent: false })); };`),
    },
    {
      description: 'saving is blocked after Decline',
      find: 'const c = checkForm(form, localToday());',
      replace: "if (declined) { setFormError('Consent was declined. A firefighter cannot be saved without consent. Choose Accept in the consent form first.'); return; }\n    const c = checkForm(form, localToday());",
    },
    {
      description: 'a saved profile clears the answer',
      find: 'setForm(emptyForm(localToday())); setOpen(false);',
      replace: 'setForm(emptyForm(localToday())); setDeclined(false); setOpen(false);',
    },
    {
      description: 'ticking the box by hand clears a Decline',
      find: "checked={form.consent} onChange={(e) => set('consent', e.target.checked)}",
      replace: "checked={form.consent} onChange={(e) => { set('consent', e.target.checked); if (e.target.checked) setDeclined(false); }}",
    },
    {
      description: 'show the Consent form row above Add firefighter',
      find: '<section aria-label="Add firefighter" className={ROW}>',
      replace: "<ConsentForm choice={declined ? 'declined' : form.consent ? 'accepted' : null} busy={busy} onAccept={acceptConsent} onDecline={declineConsent} />\n\n          <section aria-label=\"Add firefighter\" className={ROW}>",
    },
  ],
};

const CONSENT_TS = String.raw`// Part 3: the consent form shown in Settings. THIS TEXT IS A PLACEHOLDER: replace it with your real form.
// Keep CONSENT_FORM_VERSION equal to the version printed on the paper form: it is stored with every profile (consent_form_version).
// Every [FILL IN] is a decision for people (see docs/data-governance.md), not for the software.
export const CONSENT_FORM_VERSION = 'v1';
export const CONSENT_TITLE = 'Consent to record health and exposure readings';
export const CONSENT_PARAGRAPHS: readonly string[] = [
  'The PPE monitoring jacket records readings while you wear it: carbon monoxide (CO), temperature and humidity, chest motion and stillness, battery level, whether the SCBA is on, and the radio link. Heart rate is recorded only if a sensor is fitted.',
  'Your profile (name, age, height, weight, resting heart rate, smoker, years of service) is used to give you a safer advisory. Your full name is shown only on the Settings screen. Everywhere else you appear as an alias, for example FFR-01.',
  'Who can see it: only the signed-in dashboard users of this system. Who holds the map between your alias and you: [FILL IN: name, role].',
  'How long it is kept: [FILL IN: retention period]. Questions, access and deletion requests go to [FILL IN: data protection contact].',
  'Taking part is voluntary. You may withdraw your consent at any time. After you withdraw, you are set inactive, you stop wearing a jacket and you are left out of the readings download. The record that you agreed stays.',
];
`;

const CONSENT_FORM_TSX = T(String.raw`// Part 3: the consent form inside Settings. It shows the text and the two choices; what Accept and Decline do to the Add firefighter form is decided in SettingsPanel.
import { CONSENT_FORM_VERSION, CONSENT_PARAGRAPHS, CONSENT_TITLE } from '../lib/consentText.ts';

export type ConsentChoice = 'accepted' | 'declined' | null;
const BTN_BASE = 'min-h-11 whitespace-nowrap rounded-xl border px-[18px] text-[17px] font-semibold disabled:opacity-50';
const SOLID = §¤{BTN_BASE} border-accent bg-accent text-canvas hover:opacity-90§;
const SOFT_DANGER = §¤{BTN_BASE} border-red-400/50 bg-surface-2 text-red-400 hover:border-red-400§;
const ROW = 'grid gap-4 border-t border-rule px-6 py-7 md:grid-cols-[160px_minmax(0,1fr)] md:gap-6 md:px-10 md:py-9';

const STATUS: Record<'none' | 'accepted' | 'declined', string> = {
  none: 'Not answered yet. Choose Accept or Decline.',
  accepted: §Accepted. The consent box and the form version (¤{CONSENT_FORM_VERSION}) in Add firefighter are filled in. The witness name is still needed.§,
  declined: 'Declined. A firefighter cannot be added until consent is accepted.',
};

export default function ConsentForm({ choice, busy, onAccept, onDecline }: { choice: ConsentChoice; busy: boolean; onAccept: () => void; onDecline: () => void }) {
  return (
    <section aria-label="Consent agreement" className={ROW}>
      <h3 className="text-xl font-bold">Consent form</h3>
      <div className="min-w-0 space-y-4">
        <p className="m-0 text-muted">Read this to the firefighter before adding them. Their answer applies to the firefighter you add next.</p>
        <div role="region" aria-label="Consent form text" tabIndex={0} className="sleek-scroll max-h-72 space-y-3 overflow-y-auto rounded-xl border border-rule bg-surface-2 p-5">
          <h4 className="m-0 text-lg font-bold">{CONSENT_TITLE}</h4>
          <p className="m-0 text-muted">Form version {CONSENT_FORM_VERSION}</p>
          {CONSENT_PARAGRAPHS.map((p) => <p key={p} className="m-0">{p}</p>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={SOLID} aria-pressed={choice === 'accepted'} disabled={busy} onClick={onAccept}>Accept</button>
          <button type="button" className={SOFT_DANGER} aria-pressed={choice === 'declined'} disabled={busy} onClick={onDecline}>Decline</button>
        </div>
        <p data-testid="consent-status" data-choice={choice ?? 'none'} aria-live="polite" className="m-0 font-semibold">{STATUS[choice ?? 'none']}</p>
      </div>
    </section>
  );
}
`);

const TEST = T(String.raw`// @vitest-environment jsdom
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
`);

const NEW_FILES = {
  'dashboard/src/lib/consentText.ts': CONSENT_TS,
  'dashboard/src/components/ConsentForm.tsx': CONSENT_FORM_TSX,
  'dashboard/tests/consent_settings.test.tsx': TEST,
};

const KEEP = new Set(['dashboard/src/lib/consentText.ts']);

// ---------------------------------------------------------------------------------------------------------------
const rel = (p) => join(ROOT, p);
const backupOf = (p) => join(BACKUP_DIR, p);

function revert() {
  for (const p of Object.keys(EDITS)) {
    if (existsSync(backupOf(p))) { copyFileSync(backupOf(p), rel(p)); console.log('[revert] restored ' + p); }
    else console.log('[skip] no backup for ' + p + ' (nothing to restore)');
  }
  for (const p of Object.keys(NEW_FILES)) {
    if (existsSync(backupOf(p))) { copyFileSync(backupOf(p), rel(p)); console.log('[revert] restored ' + p + ' (the file that was there before)'); }
    else if (existsSync(rel(p))) { rmSync(rel(p)); console.log('[revert] removed ' + p); }
  }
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
if (!existsSync(rel('dashboard/src/components/SettingsPanel.tsx'))) { console.error('Run this from the repository root (the folder that holds "dashboard").'); process.exit(1); }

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
    // The consent text is YOURS to edit: if it exists and differs, it is never overwritten.
    if (KEEP.has(p)) { console.log('[keep] ' + p + ': exists and differs from the original (your edits are kept)'); continue; }
    mkdirSync(dirname(backupOf(p)), { recursive: true }); copyFileSync(rel(p), backupOf(p)); console.log('[backup] ' + p + ' (existing file differs, replaced)');
  }
  mkdirSync(dirname(rel(p)), { recursive: true }); writeFileSync(rel(p), content, 'utf8'); console.log('[new] ' + p);
}
console.log('\nDone. Edit the consent text in dashboard/src/lib/consentText.ts, then in dashboard/:  npx tsc --noEmit && npx vitest run');
