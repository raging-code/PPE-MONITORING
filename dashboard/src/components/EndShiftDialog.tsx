import { useState } from 'react';
import type { Api } from '../api/actions.ts';
import { endMessage, postSessionEnd, type EndBody } from '../api/shift.ts';
import { nothingOpen, type OpenItems } from '../alerts/shift.ts';
import { useLive } from '../store/live.ts';
import { useWearers } from '../store/wearers.ts';
import Modal from './Modal.tsx';
import { BTN } from './btn.ts';

export interface EndShiftDialogProps { api: Api; sessionId: number | null; items: OpenItems; onEnded: (b: EndBody) => void; onClose: () => void }

function List({ title, rows }: { title: string; rows: string[] }) {
  return rows.length === 0 ? null : (
    <section aria-label={title}>
      <h3 className="text-base font-bold">{title} ({rows.length})</h3>
      <ul className="list-disc pl-6 text-base">{rows.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </section>
  );
}

// End shift (3.7): never hides anything. It lists every open item and the operator types END. The button that opens it is off while the host is not monitoring (ADR 0084).
// ADR 0085: End shift ends monitoring. The host alarm and the alerts carry on, the browser siren of every screen goes off, and Start monitoring is pressed again for the new shift.
export default function EndShiftDialog({ api, sessionId, items, onEnded, onClose }: EndShiftDialogProps) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const roster = useLive((s) => s.roster), byNode = useWearers((s) => s.byNode);
  const jackets = roster.filter((r) => byNode[r.node_id] !== undefined).map((r) => `${r.alias}: ${byNode[r.node_id]}`);
  const ready = text.trim() === 'END' && sessionId !== null && !busy;
  const submit = async () => {
    if (sessionId === null) return;
    setBusy(true); setMsg(null);
    const r = await postSessionEnd(api, sessionId);
    setBusy(false);
    if (r.kind === 'ok') onEnded(r.body); else setMsg(endMessage(r));
  };
  return (
    <Modal label="End shift" onClose={onClose}>
      <h2 className="text-xl font-bold">End shift</h2>
      <p className="text-base">Ending the shift does not hide anything. The host closes this session, saves a backup and opens a new session at once. Frames and the host alarm continue, and open alerts and episodes carry over. Monitoring ends: the browser siren goes off on every screen until you click Start monitoring for the new shift. Every firefighter is taken off their jacket, and you confirm who wears what for the new shift.</p>
      {nothingOpen(items) ? <p className="text-base font-semibold">Nothing is open right now.</p> : (
        <div className="space-y-2">
          <List title="Open alerts" rows={items.alerts} />
          <List title="Open episodes" rows={items.episodes} />
          <List title="Latched jackets" rows={items.latched} />
        </div>
      )}
      <List title="Jackets that will be ended" rows={jackets} />
      <label className="block text-base font-semibold">Type END to confirm
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" className="mt-1 block min-h-11 w-40 rounded-xl border border-line bg-surface-2 px-3 text-base font-normal text-fg" />
      </label>
      {msg !== null && <p role="status" className="text-base font-semibold">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BTN} disabled={!ready} onClick={() => { void submit(); }}>End shift</button>
        <button type="button" className={BTN} onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}
