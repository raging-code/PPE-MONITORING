import { useEffect, useRef, useState } from 'react';
import type { Api } from '../api/actions.ts';
import { assignMessage, getFirefighters, postAssign } from '../api/firefighters.ts';
import { useLive } from '../store/live.ts';
import { confirmWearers, optionsFor, planConfirm, setWearers, sigOf, startBlocked, unconfirmWearers, useWearers } from '../store/wearers.ts';

const SEL = 'min-h-11 rounded-lg border border-line bg-surface-2 px-2 text-base text-fg';
const SOLID = 'min-h-11 rounded-xl bg-accent px-4 text-base font-bold text-canvas hover:brightness-110 disabled:opacity-50';
// Start monitoring step (ADR 0072): before the shift starts, the operator says who wears each jacket today, so the readings are stored against the right person.
// The choice starts as what the host has, one press confirms it, and a change made by anyone else after that asks again. Alias only: the name is on the Settings screen.
// ADR 0085: nothing is ever confirmed for the operator. The line below appears only after a click of this page in this shift, and its Change button opens the choices again.
// It shows nothing when the host has no firefighters yet or did not answer, so Start monitoring never waits for a host that is down.
export default function WearerConfirm({ api }: { api: Api }) {
  const roster = useLive((s) => s.roster), people = useWearers((s) => s.people), blocked = useWearers(startBlocked);
  const [pick, setPick] = useState<Record<number, string>>({}), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  // top-controls: "Change" opens the choices in a floating panel. sigOpen is who wore what when it opened, so Cancel can put the old confirmation back
  // (only if nobody else changed the wearers meanwhile: then the check stays open and asks again, as before).
  const [changing, setChanging] = useState(false), box = useRef<HTMLDivElement>(null), sigOpen = useRef<string | null>(null);
  const openChange = () => { sigOpen.current = people === null ? null : sigOf(people); setChanging(true); unconfirmWearers(); };
  const closeChange = (restore: boolean) => {
    if (busy) return;
    setChanging(false); setPick({}); setMsg(null);
    if (restore && people !== null && sigOpen.current !== null && sigOpen.current === sigOf(people)) confirmWearers();
  };
  useEffect(() => { // Escape or a click outside the chip and its panel closes it
    if (!changing) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) closeChange(true); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeChange(true); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  });
  if (people === null) return null;
  const nodes = roster.filter((r) => r.active);
  if (people.length === 0) return <p className="m-0 max-w-sm text-sm text-muted">No firefighters are set up, so the readings are not linked to a person. Add one in Settings.</p>;
  const ids = nodes.map((n) => n.node_id), mine = (n: number) => people.find((p) => p.node_id === n)?.firefighter_id;
  const chosen = (n: number) => pick[n] ?? (mine(n) === undefined ? '' : String(mine(n)));
  const confirm = async () => {
    const plan = planConfirm(ids, people, pick);
    if (plan === null) { setMsg('One firefighter cannot wear two jackets.'); return; }
    setBusy(true); setMsg(null);
    for (const c of plan) {
      const r = await postAssign(api, c.node_id, c.firefighter_id);
      if (r.kind !== 'ok') { setMsg(assignMessage(r)); setBusy(false); const l = await getFirefighters(api); if (l.kind === 'ok') setWearers(l.body); return; }
    }
    const l = await getFirefighters(api); setBusy(false);
    if (l.kind !== 'ok') { setMsg('The host did not answer. Nothing was confirmed. Try again.'); return; }
    setWearers(l.body); setPick({}); setChanging(false); confirmWearers();
  };
  // One dropdown per jacket. In the floating panel each one carries its jacket name; inline in the top bar it stays bare (the name is the tooltip and the accessible name).
  const dropdowns = (named: boolean) => nodes.map((n) => (
    <label key={n.node_id} className="flex items-center gap-2">
      {named && <span className="text-base font-semibold">{n.alias}</span>}
      <select title={n.alias} aria-label={'Firefighter for ' + n.alias} className={SEL} value={chosen(n.node_id)} disabled={busy} onChange={(e) => setPick((p) => ({ ...p, [n.node_id]: e.target.value }))}>
        <option value="">Nobody</option>
        {optionsFor(n.node_id, ids, people, pick).map((p) => <option key={p.firefighter_id} value={String(p.firefighter_id)}>{p.alias}</option>)}
      </select>
    </label>
  ));
  const confirmBtn = <button type="button" className={SOLID} disabled={busy} onClick={() => { void confirm(); }}>Confirm who wears the jackets</button>;
  // Nothing confirmed yet (first time, or a new shift): the choices sit inline in the top right.
  if (blocked && !changing) {
    return (
      <div role="group" aria-label="Who wears the jackets today" className="enter flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface px-3 py-1.5">
        {dropdowns(false)}
        {confirmBtn}
        {msg && <p role="alert" className="m-0 basis-full text-base">{msg}</p>}
      </div>
    );
  }
  // Confirmed: one small chip that never changes size. Change opens the choices in a floating panel under it, so the top bar does not move.
  const summary = 'Jackets confirmed: ' + nodes.map((n) => n.alias + ' ' + (people.find((p) => p.node_id === n.node_id)?.alias ?? 'nobody')).join(', ');
  return (
    <div ref={box} className="relative inline-flex">
      <div className={'flex items-center gap-2 rounded-xl border border-line bg-surface py-0.5 pl-3 pr-0.5 text-base font-semibold ' + (changing ? 'opacity-60' : '')}>
        <span className="max-w-[22rem] truncate" title={summary}>{summary}</span>
        <button type="button" className="min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3" aria-haspopup="dialog" aria-expanded={changing} onClick={() => (changing ? closeChange(true) : openChange())}>Change</button>
      </div>
      {changing && (
        <div role="group" aria-label="Who wears the jackets today" className="drop absolute right-0 top-full z-50 mt-2 w-max max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-4 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)]">
          <p className="m-0 mb-3 text-lg font-bold">Change who wears the jackets</p>
          <div className="flex flex-col gap-2">{dropdowns(true)}</div>
          {msg && <p role="alert" className="mb-0 mt-3 text-base">{msg}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3 disabled:opacity-50" disabled={busy} onClick={() => closeChange(true)}>Cancel</button>
            {confirmBtn}
          </div>
        </div>
      )}
    </div>
  );
}
