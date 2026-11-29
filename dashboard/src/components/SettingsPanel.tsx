import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Api } from '../api/actions.ts';
import { activeMessage, addMessage, assignMessage, checkEdit, checkForm, checkWithdrawalDate, checkWithdrawalProof, downloadReadings, editFormOf, editMessage, emptyForm, getFirefighters, isWithdrawn, postActive, postAssign, postEdit, postFirefighter, postWithdraw, readingsMessage, withdrawMessage, type EditForm, type FirefighterRow, type Form } from '../api/firefighters.ts';
import { realSaveDeps, type SaveDeps } from '../api/shift.ts';
import { useLive } from '../store/live.ts';
import { setWearers } from '../store/wearers.ts';
import { BTN } from './btn.ts';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-fg focus:border-accent focus:outline-none';
const TBTN = `${BTN} whitespace-nowrap`;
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const c = checkForm(form, localToday());
    if ('error' in c) { setFormError(c.error); return; }
    setFormError(null); setBusy(true);
    const r = await postFirefighter(api, c.body);
    setBusy(false);
    if (r.kind === 'ok') { setNote(addMessage(r)); setForm(emptyForm(localToday())); setOpen(false); await run(); } else setFormError(addMessage(r));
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
  return createPortal(
    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section aria-label="Settings" className="max-h-[88dvh] w-full max-w-6xl space-y-5 overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl sm:p-8">
      <div className="flex items-start justify-between gap-4"><div><h2 className="text-2xl font-bold tracking-tight">Settings</h2><p className="mt-1 text-base text-dim">Firefighters, consent records and who wears which jacket.</p></div>
        <button type="button" aria-label="Close settings" className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-xl font-bold text-fg hover:bg-surface-3" onClick={onClose}>✕</button>
      </div>
      {note && <p role="status" className="rounded-xl border border-line bg-surface-2 px-4 py-2 text-base font-semibold">{note}</p>}
      {load.kind === 'loading' && <p className="text-base">Loading firefighters...</p>}
      {load.kind === 'failed' && <p role="status" className="text-base font-semibold">{load.text} <button type="button" className={BTN} onClick={() => { void run(); }}>Try again</button></p>}
      {load.kind === 'ok' && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section aria-label="Firefighters" className="space-y-3 rounded-2xl border border-line bg-canvas/40 p-5 lg:col-span-2">
            <h3 className="text-lg font-bold">Firefighters</h3>
            <p className="text-base">The name is shown on this screen only. Everywhere else the alias is used.</p>
            {rows.length === 0 ? <p className="text-base">No firefighters yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[56rem] text-left text-base">
                  <thead><tr><th className="px-3 py-2 text-sm font-semibold text-dim">Alias</th><th className="px-3 py-2 text-sm font-semibold text-dim">Name</th><th className="px-3 py-2 text-sm font-semibold text-dim">Age</th><th className="px-3 py-2 text-sm font-semibold text-dim">Weight (kg)</th><th className="px-3 py-2 text-sm font-semibold text-dim">Resting HR</th><th className="px-3 py-2 text-sm font-semibold text-dim">Smoker</th><th className="px-3 py-2 text-sm font-semibold text-dim">Wears</th><th className="px-3 py-2 text-sm font-semibold text-dim">Status</th><th className="px-3 py-2 text-sm font-semibold text-dim">Profile</th></tr></thead>
                  <tbody>{rows.map((r) => <tr key={r.firefighter_id} className="border-t border-line hover:bg-surface-2/50"><td className="px-3 py-3 align-middle"><span className="rounded-lg bg-surface-2 px-2.5 py-1 font-bold">{r.alias}</span></td><td className="px-3 py-3 align-middle">{r.full_name}</td><td className="px-3 py-3 align-middle">{r.age_years}</td><td className="px-3 py-3 align-middle">{r.weight_kg}</td><td className="px-3 py-3 align-middle">{r.resting_hr}</td><td className="px-3 py-3 align-middle">{r.smoker ? 'Yes' : 'No'}</td><td className="px-3 py-3 align-middle">{isWithdrawn(r) ? 'consent withdrawn' : r.active ? nodeAlias(r.node_id) : 'inactive'}</td><td className="px-3 py-3 align-middle">{isWithdrawn(r) ? 'Consent withdrawn' : <button type="button" className={TBTN} disabled={busy} aria-label={r.active ? `Set ${r.alias} inactive` : `Set ${r.alias} active`} onClick={() => { void toggle(r); }}>{r.active ? 'Set inactive' : 'Set active'}</button>}</td><td className="px-3 py-3 align-middle">{isWithdrawn(r) ? '' : <span className="flex flex-wrap gap-2"><button type="button" className={TBTN} disabled={busy} aria-label={`Edit ${r.alias}`} onClick={() => startEdit(r)}>Edit</button><button type="button" className={TBTN} disabled={busy} aria-label={`Withdraw consent for ${r.alias}`} onClick={() => { setEditing(null); setWithdrawDate(''); setWithdrawForm(''); setWithdrawWitness(''); setConfirming(r); }}>Withdraw consent</button></span>}</td></tr>)}</tbody>
                </table>
              </div>
            )}
            {confirming && (
              <div role="alertdialog" aria-label={`Withdraw consent for ${confirming.alias}`} className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4">
                <p className="text-base font-semibold">Withdraw consent for {confirming.alias}? {confirming.alias} is set inactive, stops wearing a jacket and is left out of the readings download. The profile stays as the record. This cannot be undone here.</p>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Date consent was withdrawn (leave empty for today)<input type="date" className={FIELD} value={withdrawDate} max={localToday()} min={new Date(confirming.consent_ts).toISOString().slice(0, 10)} disabled={busy} onChange={(e) => setWithdrawDate(e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Withdrawal form reference<input type="text" className={FIELD} value={withdrawForm} maxLength={40} disabled={busy} onChange={(e) => setWithdrawForm(e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Witness to the withdrawal<input type="text" className={FIELD} value={withdrawWitness} maxLength={80} disabled={busy} onChange={(e) => setWithdrawWitness(e.target.value)} /></label>
                <div className="flex flex-wrap gap-2"><button type="button" className={BTN} disabled={busy} onClick={() => { void withdraw(confirming); }}>Yes, withdraw consent</button><button type="button" className={BTN} disabled={busy} onClick={() => setConfirming(null)}>Cancel</button></div>
              </div>
            )}
            {editing && (
              <form onSubmit={(e) => { void saveEdit(e); }} className="grid gap-4 rounded-2xl border border-line bg-surface-2 p-5 md:grid-cols-2" aria-label={`Edit ${editing.row.alias}`}>
                <h4 className="text-base font-bold md:col-span-2">Edit {editing.row.alias}</h4>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Full name<input className={FIELD} value={editing.form.name} maxLength={80} autoComplete="off" onChange={(e) => setEdit('name', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Age (years)<input className={FIELD} inputMode="numeric" value={editing.form.age} onChange={(e) => setEdit('age', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Height (cm)<input className={FIELD} inputMode="numeric" value={editing.form.height} onChange={(e) => setEdit('height', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Weight (kg)<input className={FIELD} inputMode="decimal" value={editing.form.weight} onChange={(e) => setEdit('weight', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Resting heart rate (bpm)<input className={FIELD} inputMode="numeric" value={editing.form.restingHr} onChange={(e) => setEdit('restingHr', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Maximum heart rate (bpm, optional)<input className={FIELD} inputMode="numeric" value={editing.form.maxHr} onChange={(e) => setEdit('maxHr', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Smoker
                  <select aria-label="Smoker" className={FIELD} value={editing.form.smoker} onChange={(e) => setEdit('smoker', e.target.value as EditForm['smoker'])}><option value="no">Non-smoker</option><option value="yes">Smoker</option></select>
                </label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Sex (optional)
                  <select aria-label="Sex (optional)" className={FIELD} value={editing.form.sex} onChange={(e) => setEdit('sex', e.target.value as EditForm['sex'])}><option value="">Not stated</option><option value="F">F</option><option value="M">M</option><option value="X">X</option></select>
                </label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Years of service (optional)<input className={FIELD} inputMode="decimal" value={editing.form.years} onChange={(e) => setEdit('years', e.target.value)} /></label>
                <p className="text-base md:col-span-2">The consent record is not edited here. The log records which fields changed, not their values.</p>
                {editError && <p role="alert" className="text-base font-semibold md:col-span-2">{editError}</p>}
                <div className="flex flex-wrap gap-2 md:col-span-2"><button type="submit" className={BTN} disabled={busy}>Save changes</button><button type="button" className={BTN} disabled={busy} onClick={() => { setEditing(null); setEditError(null); }}>Cancel</button></div>
              </form>
            )}
            <div className="space-y-1">
              <button type="button" className={BTN} disabled={busy} onClick={() => { void download(); }}>Download readings by firefighter</button>
              <p className="text-base">One row per reading with the alias of who wore the jacket then. The name is not in the file, and people who withdrew consent are left out.</p>
            </div>
          </section>

          <section aria-label="Who wears the jacket" className="space-y-3 rounded-2xl border border-line bg-canvas/40 p-5">
            <h3 className="text-lg font-bold">Who wears the jacket</h3>
            {nodes.length === 0 ? <p className="text-base">No responders on the roster.</p> : nodes.map((n) => {
              const mine = rows.find((r) => r.node_id === n.node_id)?.firefighter_id, chosen = pick[n.node_id] ?? (mine === undefined ? '' : String(mine));
              return (
                <div key={n.node_id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 p-3">
                  <label className="flex items-center gap-2 text-base"><span className="font-semibold">{n.alias}</span>
                    <select aria-label={`Firefighter for ${n.alias}`} className={FIELD} value={chosen} disabled={busy} onChange={(e) => setPick((p) => ({ ...p, [n.node_id]: e.target.value }))}>
                      <option value="">Nobody</option>
                      {active.filter((r) => r.node_id === null || r.node_id === n.node_id).map((r) => <option key={r.firefighter_id} value={String(r.firefighter_id)}>{r.alias} {r.full_name}</option>)}
                    </select>
                  </label>
                  <button type="button" className={BTN} disabled={busy} aria-label={`Save who wears ${n.alias}`} onClick={() => { void assign(n.node_id, chosen); }}>Save</button>
                </div>
              );
            })}
          </section>

          <section aria-label="Add firefighter" className="space-y-3 rounded-2xl border border-line bg-canvas/40 p-5">
            <button type="button" className={BTN} aria-expanded={open} onClick={() => { setOpen((v) => !v); setFormError(null); }}>Add firefighter</button>
            {open && (
              <form onSubmit={(e) => { void submit(e); }} className="grid gap-4 md:grid-cols-2" aria-label="New firefighter">
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Full name<input className={FIELD} value={form.name} maxLength={80} autoComplete="off" onChange={(e) => set('name', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Age (years)<input className={FIELD} inputMode="numeric" value={form.age} onChange={(e) => set('age', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Height (cm)<input className={FIELD} inputMode="numeric" value={form.height} onChange={(e) => set('height', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Weight (kg)<input className={FIELD} inputMode="decimal" value={form.weight} onChange={(e) => set('weight', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Resting heart rate (bpm)<input className={FIELD} inputMode="numeric" value={form.restingHr} onChange={(e) => set('restingHr', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Maximum heart rate (bpm, optional)<input className={FIELD} inputMode="numeric" value={form.maxHr} onChange={(e) => set('maxHr', e.target.value)} /></label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Smoker
                  <select aria-label="Smoker" className={FIELD} value={form.smoker} onChange={(e) => set('smoker', e.target.value as Form['smoker'])}><option value="">Choose</option><option value="no">Non-smoker</option><option value="yes">Smoker</option></select>
                </label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Sex (optional)
                  <select aria-label="Sex (optional)" className={FIELD} value={form.sex} onChange={(e) => set('sex', e.target.value as Form['sex'])}><option value="">Not stated</option><option value="F">F</option><option value="M">M</option><option value="X">X</option></select>
                </label>
                <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Years of service (optional)<input className={FIELD} inputMode="decimal" value={form.years} onChange={(e) => set('years', e.target.value)} /></label>
                <fieldset className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4 md:col-span-2">
                  <legend className="px-1 text-base font-bold">Consent</legend>
                  <label className="flex items-center gap-2 text-base"><input type="checkbox" className="size-6" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />Consent given: the firefighter signed the consent form</label>
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Consent form version<input className={FIELD} value={form.formVersion} maxLength={40} onChange={(e) => set('formVersion', e.target.value)} /></label>
                    <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Witness name<input className={FIELD} value={form.witness} maxLength={80} autoComplete="off" onChange={(e) => set('witness', e.target.value)} /></label>
                    <label className="block text-sm font-semibold text-dim [&>input]:mt-1.5 [&>input]:font-normal [&>select]:mt-1.5 [&>select]:font-normal">Consent date<input type="date" className={FIELD} value={form.date} max={localToday()} onChange={(e) => set('date', e.target.value)} /></label>
                  </div>
                </fieldset>
                {formError && <p role="alert" className="text-base font-semibold md:col-span-2">{formError}</p>}
                <div className="md:col-span-2"><button type="submit" className={BTN} disabled={busy}>Save firefighter</button></div>
              </form>
            )}
          </section>
        </div>
      )}
    </section>
    </div>, document.body);
}
