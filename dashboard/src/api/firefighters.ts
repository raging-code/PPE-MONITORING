// REST calls and form checks of the Settings screen (ADR 0071, design 3.8 FIREFIGHTER addendum): the firefighter list, Add firefighter and who wears which jacket.
// Same outcomes as api/actions.ts; nothing here throws. The ranges are the host's (services/firefighters.py RANGES), checked here only to save a round trip: the host decides.
import { request, type ActionResult, type Api } from './actions.ts';
import { realSaveDeps, type SaveDeps } from './shift.ts';

export type Sex = 'F' | 'M' | 'X';
export interface FirefighterRow {
  firefighter_id: number; alias: string; full_name: string | null; sex: Sex | null; age_years: number | null; height_cm: number | null; weight_kg: number | null; resting_hr: number | null; max_hr: number | null;
  smoker: boolean | null; years_service: number | null; consent_ts: number; consent_form_version: string; active: boolean; node_id: number | null;
  consent_withdrawn_ts?: number | null;      // ADR 0074: when the person withdrew consent; absent or null = not withdrawn (an older host sends no such field)
}
export const isWithdrawn = (r: FirefighterRow): boolean => r.consent_withdrawn_ts != null;
export interface AddBody {
  full_name: string | null; sex: Sex | null; age_years: number | null; height_cm: number | null; weight_kg: number | null; resting_hr: number | null; max_hr: number | null; smoker: boolean | null; years_service: number | null;
  consent: boolean; consent_form_version: string; consent_witness: string; consent_date: string | null;
}
export interface AddedBody { firefighter_id: number; alias: string }
export interface AssignBody { node_id: number; firefighter_id: number | null; alias: string | null; result: 'assigned' | 'ended' | 'unchanged' }

export interface ActiveBody { firefighter_id: number; alias: string; active: boolean; result: 'changed' | 'unchanged' }
export const getFirefighters = (api: Api): Promise<ActionResult<FirefighterRow[]>> => request<FirefighterRow[]>(api, 'GET', '/api/firefighters');
export const postFirefighter = (api: Api, body: AddBody): Promise<ActionResult<AddedBody>> => request<AddedBody>(api, 'POST', '/api/firefighters', body);
export const postAssign = (api: Api, nodeId: number, firefighterId: number | null): Promise<ActionResult<AssignBody>> => request<AssignBody>(api, 'POST', '/api/firefighters/assign', { node_id: nodeId, firefighter_id: firefighterId });

export const postActive = (api: Api, firefighterId: number, active: boolean): Promise<ActionResult<ActiveBody>> => request<ActiveBody>(api, 'POST', '/api/firefighters/active', { firefighter_id: firefighterId, active });
// ADR 0074: edit a profile and withdraw consent.
export type EditBody = { firefighter_id: number } & Partial<{ full_name: string | null; sex: Sex | null; age_years: number | null; height_cm: number | null; weight_kg: number | null; resting_hr: number | null; max_hr: number | null; smoker: boolean | null; years_service: number | null }>;
export interface EditedBody { firefighter_id: number; alias: string; result: 'changed' | 'unchanged'; changed: string[] }
export interface WithdrawnBody { firefighter_id: number; alias: string; result: 'withdrawn' | 'unchanged' }
export const postEdit = (api: Api, body: EditBody): Promise<ActionResult<EditedBody>> => request<EditedBody>(api, 'POST', '/api/firefighters/edit', body);
// ADR 0076: the optional date of the withdrawal (YYYY-MM-DD). It is sent only when filled in, so a plain withdrawal sends exactly {firefighter_id}.
// ADR 0077: the reference of the paper withdrawal form and its witness are required, like the form version and the witness of the consent. Both are sent trimmed.
export interface WithdrawProof { formRef: string; witness: string }
export const postWithdraw = (api: Api, firefighterId: number, proof: WithdrawProof, withdrawalDate?: string): Promise<ActionResult<WithdrawnBody>> =>
  request<WithdrawnBody>(api, 'POST', '/api/firefighters/withdraw', { firefighter_id: firefighterId, withdrawal_form_ref: proof.formRef.trim(), withdrawal_witness: proof.witness.trim(), ...(withdrawalDate ? { withdrawal_date: withdrawalDate } : {}) });
// The first problem with the proof of a withdrawal as a sentence, or null. The limits are those of the host (40 and 80 characters).
export function checkWithdrawalProof(formRef: string, witness: string): string | null {
  if (formRef.trim() === '') return 'Enter the reference of the withdrawal form.';
  if (witness.trim() === '') return 'Enter the name of the witness.';
  if (formRef.trim().length > 40) return 'The form reference is at most 40 characters.';
  if (witness.trim().length > 80) return 'The witness name is at most 80 characters.';
  return null;
}
// The first problem with the date of a withdrawal as a sentence, or null. '' means today. today is YYYY-MM-DD in this screen's local date; the consent day is read as UTC like the host does.
export function checkWithdrawalDate(date: string, today: string, consentTs: number): string | null {
  if (date === '') return null;
  if (date > today) return 'The withdrawal date cannot be in the future.';
  if (Number.isFinite(consentTs) && date < new Date(consentTs).toISOString().slice(0, 10)) return 'The withdrawal date cannot be before the consent date.';
  return null;
}
const recovering = (r: { retryAfterS?: number | null }) => `The host is recovering. Try again${r.retryAfterS ? ` in ${Math.ceil(r.retryAfterS)} s` : ' in a moment'}.`;
export function addMessage(r: ActionResult<AddedBody>): string {
  switch (r.kind) {
    case 'ok': return `Saved as ${r.body.alias}.`;
    case 'conflict': return r.code === 'RECOVERING' ? recovering(r) : 'The host refused the change.';
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': return 'The host did not answer. Nothing was saved. Try again.';
    case 'gone': return 'The host does not know this request.';
    case 'bad': return `Not accepted: ${r.detail}`;
  }
}
export function assignMessage(r: ActionResult<AssignBody>): string {
  switch (r.kind) {
    case 'ok': return r.body.result === 'assigned' ? `${r.body.alias} now wears this jacket.` : r.body.result === 'ended' ? 'Nobody is assigned to this jacket now.' : 'No change.';
    case 'conflict': return r.code === 'RECOVERING' ? recovering(r) : 'That firefighter cannot be assigned: inactive, or already on another jacket.';
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': return 'The host did not answer. Nothing was changed. Try again.';
    case 'gone': return 'The host has no such jacket or firefighter.';
    case 'bad': return `Not accepted: ${r.detail}`;
  }
}
// ADR 0072: set inactive (the jacket they wear is ended) or active again. alias is the one the person pressed, so no name is needed here.
export function activeMessage(r: ActionResult<ActiveBody>, alias: string): string {
  switch (r.kind) {
    case 'ok': return r.body.result === 'unchanged' ? 'No change.' : r.body.active ? `${alias} is active again.` : `${alias} is inactive now and no longer wears a jacket.`;
    case 'conflict': return r.code === 'RECOVERING' ? recovering(r) : 'The host refused the change.';
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': return 'The host did not answer. Nothing was changed. Try again.';
    case 'gone': return 'The host does not know this firefighter.';
    case 'bad': return `Not accepted: ${r.detail}`;
  }
}
export function editMessage(r: ActionResult<EditedBody>, alias: string): string {
  switch (r.kind) {
    case 'ok': return r.body.result === 'unchanged' ? 'No change.' : `Saved the changes to ${alias}.`;
    case 'conflict': return r.code === 'RECOVERING' ? recovering(r) : `The host refused the change. ${alias} may have withdrawn consent, and then the profile cannot be edited.`;
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': return 'The host did not answer. Nothing was changed. Try again.';
    case 'gone': return 'The host does not know this firefighter.';
    case 'bad': return `Not accepted: ${r.detail}`;
  }
}
export function withdrawMessage(r: ActionResult<WithdrawnBody>, alias: string, date = ''): string {
  switch (r.kind) {
    case 'ok': return r.body.result === 'unchanged' ? `Consent was already withdrawn for ${alias}.` : `Consent withdrawn for ${alias}${date ? ` (dated ${date})` : ''}. ${alias} is inactive, wears no jacket and is left out of the readings download.`;
    case 'conflict': return r.code === 'RECOVERING' ? recovering(r) : 'The host refused the change.';
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': return 'The host did not answer. Nothing was changed. Try again.';
    case 'gone': return 'The host does not know this firefighter.';
    case 'bad': return `Not accepted: ${r.detail}`;
  }
}
// The alias of the firefighter who wears each node now (active profiles only). No name leaves this function: the node card shows the alias.
export function wearersOf(rows: FirefighterRow[]): Record<number, string> {
  const out: Record<number, string> = {};
  for (const r of rows) if (r.active && r.node_id !== null) out[r.node_id] = r.alias;
  return out;
}

// ---- the Add firefighter form ----
export interface Form {
  name: string; age: string; height: string; weight: string; restingHr: string; maxHr: string; sex: '' | Sex; smoker: '' | 'yes' | 'no'; years: string;
  consent: boolean; formVersion: string; witness: string; date: string;
}
export const emptyForm = (today: string): Form => ({ name: '', age: '', height: '', weight: '', restingHr: '', maxHr: '', sex: '', smoker: '', years: '', consent: false, formVersion: '', witness: '', date: today });
export const RANGES = { age: [16, 80], height: [120, 230], weight: [30, 250], restingHr: [30, 120], maxHr: [100, 230], years: [0, 60] } as const;

function num(label: string, text: string, [lo, hi]: readonly [number, number], integer: boolean, required: boolean): { error: string } | { value: number | null } {
  const t = text.trim();
  if (t === '') return required ? { error: `${label} is required.` } : { value: null };
  if (!/^\d+(\.\d+)?$/.test(t) || (integer && t.includes('.'))) return { error: `${label} must be a ${integer ? 'whole ' : ''}number.` };
  const v = Number(t);
  return v >= lo && v <= hi ? { value: v } : { error: `${label} must be ${lo} to ${hi}.` };
}
// The first problem as one sentence, or the body to send. today is YYYY-MM-DD in this screen's local date.
export function checkForm(f: Form, today: string): { error: string } | { body: AddBody } {
  const name = f.name.trim(), form = f.formVersion.trim(), witness = f.witness.trim();
  if (name.length > 80) return { error: 'Full name is at most 80 characters.' };
  const age = num('Age', f.age, RANGES.age, true, false), height = num('Height', f.height, RANGES.height, true, false), weight = num('Weight', f.weight, RANGES.weight, false, false);
  const rhr = num('Resting heart rate', f.restingHr, RANGES.restingHr, true, false), mhr = num('Maximum heart rate', f.maxHr, RANGES.maxHr, true, false), ys = num('Years of service', f.years, RANGES.years, false, false);
  for (const n of [age, height, weight, rhr, mhr, ys]) if ('error' in n) return { error: n.error };
  const a = age as { value: number | null }, h = height as { value: number | null }, w = weight as { value: number | null }, r = rhr as { value: number | null }, m = mhr as { value: number | null }, y = ys as { value: number | null };
  if (m.value !== null && r.value !== null && m.value <= r.value) return { error: 'Maximum heart rate must be above the resting heart rate.' };
  if (!f.consent) return { error: 'Tick the consent box: a profile is saved only with consent.' };
  if (!form) return { error: 'The consent form version is required.' };
  if (!witness) return { error: 'The consent witness is required.' };
  if (f.date && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return { error: 'The consent date must be a date.' };
  if (f.date > today) return { error: 'The consent date cannot be in the future.' };
  return { body: { full_name: name === '' ? null : name, sex: f.sex === '' ? null : f.sex, age_years: a.value, height_cm: h.value, weight_kg: w.value, resting_hr: r.value, max_hr: m.value, smoker: f.smoker === '' ? null : f.smoker === 'yes', years_service: y.value,
    consent: true, consent_form_version: form, consent_witness: witness, consent_date: f.date === '' ? null : f.date } };
}
// ---- the Edit form (ADR 0074): the same fields and ranges as the Add form, starting at what the host has; only what differs is sent ----
export interface EditForm { name: string; age: string; height: string; weight: string; restingHr: string; maxHr: string; sex: '' | Sex; smoker: '' | 'yes' | 'no'; years: string }
export const editFormOf = (r: FirefighterRow): EditForm => ({ name: r.full_name ?? '', age: r.age_years === null ? '' : String(r.age_years), height: r.height_cm === null ? '' : String(r.height_cm), weight: r.weight_kg === null ? '' : String(r.weight_kg), restingHr: r.resting_hr === null ? '' : String(r.resting_hr),
  maxHr: r.max_hr === null ? '' : String(r.max_hr), sex: r.sex ?? '', smoker: r.smoker === null ? '' : r.smoker ? 'yes' : 'no', years: r.years_service === null ? '' : String(r.years_service) });
// The first problem as one sentence, or the body with only the fields that differ from the row. Nothing differs: 'Nothing was changed.'
export function checkEdit(f: EditForm, row: FirefighterRow): { error: string } | { body: EditBody } {
  const name = f.name.trim();
  if (name.length > 80) return { error: 'Full name is at most 80 characters.' };
  const age = num('Age', f.age, RANGES.age, true, false), height = num('Height', f.height, RANGES.height, true, false), weight = num('Weight', f.weight, RANGES.weight, false, false);
  const rhr = num('Resting heart rate', f.restingHr, RANGES.restingHr, true, false), mhr = num('Maximum heart rate', f.maxHr, RANGES.maxHr, true, false), ys = num('Years of service', f.years, RANGES.years, false, false);
  for (const n of [age, height, weight, rhr, mhr, ys]) if ('error' in n) return { error: n.error };
  const a = age as { value: number | null }, h = height as { value: number | null }, w = weight as { value: number | null }, r = rhr as { value: number | null }, m = mhr as { value: number | null }, y = ys as { value: number | null };
  if (m.value !== null && r.value !== null && m.value <= r.value) return { error: 'Maximum heart rate must be above the resting heart rate.' };
  const body: EditBody = { firefighter_id: row.firefighter_id }, sex = f.sex === '' ? null : f.sex, smoker = f.smoker === '' ? null : f.smoker === 'yes';
  const nm = name === '' ? null : name;      // Part 4b: a blank name clears the name
  if (nm !== row.full_name) body.full_name = nm;
  if (sex !== row.sex) body.sex = sex;
  if (a.value !== row.age_years) body.age_years = a.value;
  if (h.value !== row.height_cm) body.height_cm = h.value;
  if (w.value !== row.weight_kg) body.weight_kg = w.value;
  if (r.value !== row.resting_hr) body.resting_hr = r.value;
  if (m.value !== row.max_hr) body.max_hr = m.value;
  if (smoker !== row.smoker) body.smoker = smoker;
  if (y.value !== row.years_service) body.years_service = y.value;
  return Object.keys(body).length === 1 ? { error: 'Nothing was changed.' } : { body };
}
// ADR 0073: the readings of each firefighter as a CSV. The same authenticated fetch, blob and object URL as the other CSV files (a plain link carries no Authorization header); the file holds the alias, never the name.
export async function downloadReadings(api: Api, deps: SaveDeps = realSaveDeps()): Promise<'saved' | 'auth' | 'failed'> {
  let res: Response;
  try { res = await api.fetchFn('/api/firefighters/readings.csv', { method: 'GET', headers: { Authorization: `Bearer ${api.getToken() ?? ''}` } }); } catch { return 'failed'; }
  if (res.status === 401 || res.status === 403) return 'auth';
  if (res.status !== 200) return 'failed';
  let blob: Blob;
  try { blob = await res.blob(); } catch { return 'failed'; }
  const url = deps.createObjectURL(blob);
  deps.click(url, 'firefighter-readings.csv');
  deps.revokeObjectURL(url);
  return 'saved';
}
export const readingsMessage = (r: 'saved' | 'auth' | 'failed'): string => (r === 'saved' ? 'Saved firefighter-readings.csv. It shows the alias, not the name. People who withdrew consent are left out.' : r === 'auth' ? 'Not signed in. Log in again.' : 'The host did not send the file. Try again.');
