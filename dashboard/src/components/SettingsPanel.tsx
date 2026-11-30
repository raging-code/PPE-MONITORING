import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Api } from '../api/actions.ts';
import { activeMessage, addMessage, assignMessage, checkEdit, checkForm, checkWithdrawalDate, checkWithdrawalProof, downloadReadings, editFormOf, editMessage, emptyForm, getFirefighters, isWithdrawn, postActive, postAssign, postEdit, postFirefighter, postWithdraw, readingsMessage, withdrawMessage, type EditForm, type FirefighterRow, type Form } from '../api/firefighters.ts';
import { realSaveDeps, type SaveDeps } from '../api/shift.ts';
import { useLive } from '../store/live.ts';
import { setWearers } from '../store/wearers.ts';
import ConsentForm, { consentStatus } from './ConsentForm.tsx'; // part 3: the consent form pop-up, opened from Add firefighter
import { CONSENT_FORM_VERSION } from '../lib/consentText.ts';

// Settings look (Design A): one container, thin dividers, no inner cards. Rule colour --color-rule, small grey text --color-muted / --color-dim.
const FIELD = 'min-h-12 w-full rounded-xl border border-rule bg-surface-2 px-3.5 text-[17px] text-fg focus:border-accent focus:outline-none';
const LABEL = 'block text-[15px] font-semibold text-muted [&>input]:mt-2 [&>input]:font-normal [&>select]:mt-2 [&>select]:font-normal';
const BTN_BASE = 'min-h-11 whitespace-nowrap rounded-xl border px-[18px] text-[17px] font-semibold disabled:opacity-50';
const SOLID = `${BTN_BASE} border-accent bg-accent text-canvas hover:opacity-90`;
const SOFT = `${BTN_BASE} border-rule bg-surface-2 text-fg hover:border-[#3a404a]`;
const SOFT_DANGER = `${BTN_BASE} border-red-400/50 bg-surface-2 text-red-400 hover:border-red-400`;
const LINK_BASE = 'min-h-11 whitespace-nowrap px-1 py-2 text-[17px] font-semibold hover:underline disabled:opacity-50';
const LINK = `${LINK_BASE} text-accent`;
const LINK_DANGER = `${LINK_BASE} text-red-400`;
const ROW = 'grid gap-4 border-t border-rule px-6 py-7 md:grid-cols-[160px_minmax(0,1fr)] md:gap-6 md:px-10 md:py-9';
const TITLE = 'text-xl font-bold';
const SUBFORM = 'mt-7 border-t border-dashed border-rule pt-7';
const pad = (n: number) => String(n).padStart(2, '0');
export const localToday = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
type Load = { kind: 'loading' } | { kind: 'ok' } | { kind: 'failed'; text: string };

// Settings (ADR 0071): who the firefighters are and who wears which jacket. It opens from the top strip like the Sessions list, sits in normal flow and scrolls inside itself.
// The full name is shown on this screen only; the node cards, the alerts and the log carry the alias (FFR-01). Adding a firefighter needs the consent record.
export default function SettingsPanel({ api, onClose, saveDeps }: { api: Api; onClose: () => void; saveDeps?: SaveDeps }) {
  const roster = useLive((s) => s.roster);
  const [load, setLoad] = useState<Load>({ kind: 'loading' }), [rows, setRows] = useState<FirefighterRow[]>([]);
  const [open, setOpen] = useState(false), [form, setForm] = useState<Form>(() => emptyForm(localToday())), [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ row: FirefighterRow; form: EditForm } | null>(null), [editError, setEditError] = useState<string | null>(null), [confirming, setConfirming] = useState<FirefighterRow | null>(null), [withdrawDate, setWithdrawDate] = useState(''), [withdrawForm, setWithdrawForm] = useState(''), [withdrawWitness, setWithdrawWitness] = useState('');      // ADR 0076
  const [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null), [pick, setPick] = useState<Record<number, string>>({});
  const run = useCallback(async () => {
    const r = await getFirefighters(api);
    if (r.kind === 'ok') { setRows(r.body); setWearers(r.body); setLoad({ kind: 'ok' }); }
    else setLoad({ kind: 'failed', text: r.kind === 'auth' ? 'Not signed in. Log in again.' : 'The host did not answer. Try again.' });
  }, [api]);
  useEffect(() => { void run(); }, [run]);
  function set<K extends keyof Form>(k: K, v: Form[K]) { setForm((f) => ({ ...f, [k]: v })); }
  // Part 3: the Consent form button in Add firefighter opens the pop-up. Accept ticks the consent box and fills the form version (the witness stays the operator's to type); Decline unticks it and blocks saving. Both close the pop-up.
  const [declined, setDeclined] = useState(false), [consentOpen, setConsentOpen] = useState(false);
  const acceptConsent = () => { setConsentOpen(false); setDeclined(false); setFormError(null); setForm((f) => ({ ...f, consent: true, formVersion: f.formVersion.trim() === '' ? CONSENT_FORM_VERSION : f.formVersion })); };
  const declineConsent = () => { setConsentOpen(false); setDeclined(true); setFormError(null); setForm((f) => ({ ...f, consent: false })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (declined) { setFormError('Consent was declined. A firefighter cannot be saved without consent. Choose Accept in the consent form first.'); return; }
    const c = checkForm(form, localToday());
    if ('error' in c) { setFormError(c.error); return; }
    setFormError(null); setBusy(true);
    const r = await postFirefighter(api, c.body);
    setBusy(false);
    if (r.kind === 'ok') { setNote(addMessage(r)); setForm(emptyForm(localToday())); setDeclined(false); setOpen(false); await run(); } else setFormError(addMessage(r));
  };
  const assign = async (nodeId: number, chosen: string) => {
    setBusy(true); setNote(null);
    const r = await postAssign(api, nodeId, chosen === '' ? null : Number(chosen));
    setBusy(false); setNote(assignMessage(r));
    if (r.kind === 'ok') { setPick((p) => { const n = { ...p }; delete n[nodeId]; return n; }); await run(); }
  };
  const toggle = async (r: FirefighterRow) => {
    setBusy(true); setNote(null);
    const res = await postActive(api, r.firefighter_id, !r.active);
    setBusy(false); setNote(activeMessage(res, r.alias));
    if (res.kind === 'ok') await run();
  };
  const startEdit = (r: FirefighterRow) => { setConfirming(null); setEditError(null); setNote(null); setEditing({ row: r, form: editFormOf(r) }); };
  const setEdit = <K extends keyof EditForm>(k: K, v: EditForm[K]) => setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));
  const saveEdit = async (e: FormEvent) => {      // ADR 0074: only the fields that differ are sent
    e.preventDefault(); if (!editing) return;
    const c = checkEdit(editing.form, editing.row);
    if ('error' in c) { setEditError(c.error); return; }
    setEditError(null); setBusy(true);
    const r = await postEdit(api, c.body);
    setBusy(false);
    if (r.kind === 'ok') { setNote(editMessage(r, editing.row.alias)); setEditing(null); await run(); } else setEditError(editMessage(r, editing.row.alias));
  };
  const withdraw = async (r: FirefighterRow) => {      // ADR 0074: asked first; it cannot be undone here
    setBusy(true); setNote(null);
    const noProof = checkWithdrawalProof(withdrawForm, withdrawWitness);      // ADR 0077: the form reference and the witness come first
    if (noProof) { setBusy(false); setNote(noProof); return; }
    const bad = checkWithdrawalDate(withdrawDate, localToday(), r.consent_ts);      // ADR 0076: the same checks as the host, so a wrong date is said before anything is sent
    if (bad) { setBusy(false); setNote(bad); return; }
    const res = await postWithdraw(api, r.firefighter_id, { formRef: withdrawForm, witness: withdrawWitness }, withdrawDate);
    setBusy(false); setNote(withdrawMessage(res, r.alias, withdrawDate));
    if (res.kind === 'ok') { setConfirming(null); setEditing(null); await run(); }
  };
  const download = async () => {      // ADR 0073: the readings of each firefighter, alias only
    setBusy(true); setNote(null);
    const r = await downloadReadings(api, saveDeps ?? realSaveDeps());
    setBusy(false); setNote(readingsMessage(r));
  };
  const nodeAlias = (id: number | null) => (id === null ? 'none' : roster.find((r) => r.node_id === id)?.alias ?? `node ${id}`);
  const active = rows.filter((r) => r.active), nodes = roster.filter((r) => r.active);

  // S7-9 (ADR 0079): a centered pop-up over the rest of the page (dimmed and blurred). Part 29.7: drawn in document.body, because the blurred header made "fixed" relative to itself and clipped it to the top strip.
  // Design A: one container; the sections are rows separated by thin lines (title on the left, content on the right). No cards, no gradients.
  return createPortal(
    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section aria-label="Settings" className="sleek-scroll max-h-[88dvh] w-full max-w-[1280px] overflow-y-auto rounded-3xl border border-rule bg-surface text-[17px] leading-normal text-fg">
      <div className="flex items-start justify-between gap-4 px-6 py-6 md:px-10 md:pb-7 md:pt-8">
        <h2 className="text-[32px] font-bold tracking-[-0.02em]">Settings</h2>
        <button type="button" aria-label="Close settings" className="flex size-11 items-center justify-center rounded-xl border border-rule bg-transparent text-xl text-muted hover:bg-surface-2 hover:text-fg" onClick={onClose}>✕</button>
      </div>
      {note && <p role="status" className="border-t border-rule px-6 py-4 font-semibold md:px-10">{note}</p>}
      {load.kind === 'loading' && <p className="border-t border-rule px-6 py-7 md:px-10">Loading firefighters...</p>}
      {load.kind === 'failed' && <p role="status" className="border-t border-rule px-6 py-7 font-semibold md:px-10">{load.text} <button type="button" className={SOFT} onClick={() => { void run(); }}>Try again</button></p>}
      {load.kind === 'ok' && (
        <>
          <section aria-label="Firefighters" className={ROW}>
            <h3 className={TITLE}>Firefighters</h3>
            <div className="min-w-0">
              {rows.length === 0 ? <p>No firefighters yet.</p> : (
                <div className="sleek-scroll overflow-x-auto">
                  <table className="ff-table">
                    <thead><tr><th>Alias</th><th>Name</th><th>Jacket</th><th>Status</th><th>Age</th><th>Weight (kg)</th><th>Rest HR</th><th>Smoker</th><th><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>{rows.map((r) => <tr key={r.firefighter_id}>
                      <td><span className="rounded-full border border-rule bg-surface-2 px-3 py-0.5 font-semibold tracking-wide">{r.alias}</span></td>
                      <td>{r.full_name ?? '—'}</td>
                      <td>{!isWithdrawn(r) && r.active && r.node_id !== null ? <span className="rounded-full border border-rule bg-surface-2 px-3 py-0.5 font-semibold tracking-wide">{nodeAlias(r.node_id)}</span> : '—'}</td>
                      <td className="font-semibold">{isWithdrawn(r) ? 'Consent withdrawn' : r.active ? 'Active' : 'Inactive'}</td>
                      <td>{r.age_years ?? '—'}</td><td>{r.weight_kg ?? '—'}</td><td>{r.resting_hr ?? '—'}</td><td>{r.smoker === null ? '—' : r.smoker ? 'Yes' : 'No'}</td>
                      <td>{isWithdrawn(r) ? null : <div className="flex justify-end gap-1.5"><button type="button" className={LINK} disabled={busy} aria-label={`Edit ${r.alias}`} onClick={() => startEdit(r)}>Edit</button><button type="button" className={LINK} disabled={busy} aria-label={r.active ? `Set ${r.alias} inactive` : `Set ${r.alias} active`} onClick={() => { void toggle(r); }}>{r.active ? 'Set inactive' : 'Set active'}</button><button type="button" className={LINK_DANGER} disabled={busy} aria-label={`Withdraw consent for ${r.alias}`} onClick={() => { setEditing(null); setWithdrawDate(''); setWithdrawForm(''); setWithdrawWitness(''); setConfirming(r); }}>Withdraw</button></div>}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
              )}
              {confirming && (
                <div role="alertdialog" aria-label={`Withdraw consent for ${confirming.alias}`} className={`${SUBFORM} space-y-4`}>
                  <p className="font-semibold">Withdraw consent for {confirming.alias}? {confirming.alias} is set inactive, stops wearing a jacket and is left out of the readings download. The profile stays as the record. This cannot be undone here.</p>
                  <label className={LABEL}>Date consent was withdrawn (leave empty for today)<input type="date" className={FIELD} value={withdrawDate} max={localToday()} min={new Date(confirming.consent_ts).toISOString().slice(0, 10)} disabled={busy} onChange={(e) => setWithdrawDate(e.target.value)} /></label>
                  <label className={LABEL}>Withdrawal form reference<input type="text" className={FIELD} value={withdrawForm} maxLength={40} disabled={busy} onChange={(e) => setWithdrawForm(e.target.value)} /></label>
                  <label className={LABEL}>Witness to the withdrawal<input type="text" className={FIELD} value={withdrawWitness} maxLength={80} disabled={busy} onChange={(e) => setWithdrawWitness(e.target.value)} /></label>
                  <div className="flex flex-wrap gap-3"><button type="button" className={SOFT_DANGER} disabled={busy} onClick={() => { void withdraw(confirming); }}>Yes, withdraw consent</button><button type="button" className={SOFT} disabled={busy} onClick={() => setConfirming(null)}>Cancel</button></div>
                </div>
              )}
              {editing && (
                <form onSubmit={(e) => { void saveEdit(e); }} className={`${SUBFORM} grid gap-5 md:grid-cols-3`} aria-label={`Edit ${editing.row.alias}`}>
                  <h4 className="text-lg font-bold md:col-span-3">Edit {editing.row.alias}</h4>
                  <label className={`${LABEL} md:col-span-3`}>Full name<input className={FIELD} value={editing.form.name} maxLength={80} autoComplete="off" onChange={(e) => setEdit('name', e.target.value)} /></label>
                  <label className={LABEL}>Age (years)<input className={FIELD} inputMode="numeric" value={editing.form.age} onChange={(e) => setEdit('age', e.target.value)} /></label>
                  <label className={LABEL}>Height (cm)<input className={FIELD} inputMode="numeric" value={editing.form.height} onChange={(e) => setEdit('height', e.target.value)} /></label>
                  <label className={LABEL}>Weight (kg)<input className={FIELD} inputMode="decimal" value={editing.form.weight} onChange={(e) => setEdit('weight', e.target.value)} /></label>
                  <label className={LABEL}>Resting heart rate (bpm)<input className={FIELD} inputMode="numeric" value={editing.form.restingHr} onChange={(e) => setEdit('restingHr', e.target.value)} /></label>
                  <label className={LABEL}>Maximum heart rate (bpm, optional)<input className={FIELD} inputMode="numeric" value={editing.form.maxHr} onChange={(e) => setEdit('maxHr', e.target.value)} /></label>
                  <label className={LABEL}>Smoker
                    <select aria-label="Smoker" className={FIELD} value={editing.form.smoker} onChange={(e) => setEdit('smoker', e.target.value as EditForm['smoker'])}><option value="">Not given</option><option value="no">Non-smoker</option><option value="yes">Smoker</option></select>
                  </label>
                  <label className={LABEL}>Sex (optional)
                    <select aria-label="Sex (optional)" className={FIELD} value={editing.form.sex} onChange={(e) => setEdit('sex', e.target.value as EditForm['sex'])}><option value="">Not stated</option><option value="F">F</option><option value="M">M</option><option value="X">X</option></select>
                  </label>
                  <label className={LABEL}>Years of service (optional)<input className={FIELD} inputMode="decimal" value={editing.form.years} onChange={(e) => setEdit('years', e.target.value)} /></label>
                  <p className="text-muted md:col-span-3">The consent record is not edited here. The log records which fields changed, not their values.</p>
                  {editError && <p role="alert" className="font-semibold md:col-span-3">{editError}</p>}
                  <div className="flex flex-wrap gap-3 md:col-span-3"><button type="submit" className={SOLID} disabled={busy}>Save changes</button><button type="button" className={SOFT} disabled={busy} onClick={() => { setEditing(null); setEditError(null); }}>Cancel</button></div>
                </form>
              )}
              <div className="mt-5"><button type="button" className={SOLID} disabled={busy} aria-label="Download readings by firefighter" onClick={() => { void download(); }}>Download readings</button></div>
            </div>
          </section>

          <section aria-label="Who wears the jacket" className={ROW}>
            <h3 className={TITLE}>Who wears the jacket</h3>
            <div>
              {nodes.length === 0 ? <p>No responders on the roster.</p> : nodes.map((n) => {
                const mine = rows.find((r) => r.node_id === n.node_id)?.firefighter_id, chosen = pick[n.node_id] ?? (mine === undefined ? '' : String(mine));
                return (
                  <div key={n.node_id} className="flex flex-wrap items-center gap-4 border-t border-rule py-3.5 first:border-t-0 first:pt-0">
                    <label className="flex min-w-0 flex-1 items-center gap-4"><span className="w-[90px] shrink-0 text-[19px] font-bold">{n.alias}</span>
                      <select aria-label={`Firefighter for ${n.alias}`} className={`${FIELD} max-w-[380px] flex-1`} value={chosen} disabled={busy} onChange={(e) => setPick((p) => ({ ...p, [n.node_id]: e.target.value }))}>
                        <option value="">Nobody</option>
                        {active.filter((r) => r.node_id === null || r.node_id === n.node_id).map((r) => <option key={r.firefighter_id} value={String(r.firefighter_id)}>{r.full_name ? r.alias + ' ' + r.full_name : r.alias}</option>)}
                      </select>
                    </label>
                    <button type="button" className={SOFT} disabled={busy} aria-label={`Save who wears ${n.alias}`} onClick={() => { void assign(n.node_id, chosen); }}>Save</button>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-label="Add firefighter" className={ROW}>
            <h3 className={TITLE}>Add firefighter</h3>
            <div>
              <button type="button" className={SOLID} aria-expanded={open} onClick={() => { setOpen((v) => !v); setFormError(null); }}>Add firefighter</button>
              {open && (
                <form onSubmit={(e) => { void submit(e); }} className={`${SUBFORM} grid gap-5 md:grid-cols-3`} aria-label="New firefighter">
                  <p className="md:col-span-3">Everything here is optional except the consent tick, the consent form version and the witness name.</p>
                  <label className={`${LABEL} md:col-span-3`}>Full name<input className={FIELD} value={form.name} maxLength={80} autoComplete="off" onChange={(e) => set('name', e.target.value)} /></label>
                  <label className={LABEL}>Age (years)<input className={FIELD} inputMode="numeric" value={form.age} onChange={(e) => set('age', e.target.value)} /></label>
                  <label className={LABEL}>Height (cm)<input className={FIELD} inputMode="numeric" value={form.height} onChange={(e) => set('height', e.target.value)} /></label>
                  <label className={LABEL}>Weight (kg)<input className={FIELD} inputMode="decimal" value={form.weight} onChange={(e) => set('weight', e.target.value)} /></label>
                  <label className={LABEL}>Resting heart rate (bpm)<input className={FIELD} inputMode="numeric" value={form.restingHr} onChange={(e) => set('restingHr', e.target.value)} /></label>
                  <label className={LABEL}>Maximum heart rate (bpm, optional)<input className={FIELD} inputMode="numeric" value={form.maxHr} onChange={(e) => set('maxHr', e.target.value)} /></label>
                  <label className={LABEL}>Smoker
                    <select aria-label="Smoker" className={FIELD} value={form.smoker} onChange={(e) => set('smoker', e.target.value as Form['smoker'])}><option value="">Not given</option><option value="no">Non-smoker</option><option value="yes">Smoker</option></select>
                  </label>
                  <label className={LABEL}>Sex (optional)
                    <select aria-label="Sex (optional)" className={FIELD} value={form.sex} onChange={(e) => set('sex', e.target.value as Form['sex'])}><option value="">Not stated</option><option value="F">F</option><option value="M">M</option><option value="X">X</option></select>
                  </label>
                  <label className={LABEL}>Years of service (optional)<input className={FIELD} inputMode="decimal" value={form.years} onChange={(e) => set('years', e.target.value)} /></label>
                  <fieldset className="space-y-4 border-0 p-0 md:col-span-3">
                    <legend className="mb-4 w-full border-t border-rule pt-5 text-lg font-bold">Consent</legend>
                    <div className="flex flex-wrap items-center gap-3">
                      <button type="button" className={SOFT} aria-haspopup="dialog" disabled={busy} onClick={() => setConsentOpen(true)}>Consent form</button>
                      <p data-testid="consent-status" data-choice={declined ? 'declined' : form.consent ? 'accepted' : 'none'} aria-live="polite" className="m-0 font-semibold">{consentStatus(declined ? 'declined' : form.consent ? 'accepted' : null)}</p>
                    </div>
                    {consentOpen && <ConsentForm busy={busy} onAccept={acceptConsent} onDecline={declineConsent} onClose={() => setConsentOpen(false)} />}
                    <label className="flex items-center gap-3"><input type="checkbox" className="size-[22px] accent-accent" checked={form.consent} onChange={(e) => { set('consent', e.target.checked); if (e.target.checked) setDeclined(false); }} />Consent given: the firefighter signed the consent form</label>
                    <div className="grid gap-5 md:grid-cols-3">
                      <label className={LABEL}>Consent form version<input className={FIELD} value={form.formVersion} maxLength={40} onChange={(e) => set('formVersion', e.target.value)} /></label>
                      <label className={LABEL}>Witness name<input className={FIELD} value={form.witness} maxLength={80} autoComplete="off" onChange={(e) => set('witness', e.target.value)} /></label>
                      <label className={LABEL}>Consent date<input type="date" className={FIELD} value={form.date} max={localToday()} onChange={(e) => set('date', e.target.value)} /></label>
                    </div>
                  </fieldset>
                  {formError && <p role="alert" className="font-semibold md:col-span-3">{formError}</p>}
                  <div className="md:col-span-3"><button type="submit" className={SOLID} disabled={busy}>Save firefighter</button></div>
                </form>
              )}
            </div>
          </section>
        </>
      )}
    </section>
    </div>, document.body);
}
