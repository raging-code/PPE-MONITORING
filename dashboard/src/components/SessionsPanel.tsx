import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Api } from '../api/actions.ts';
import { getSessions, type SessionRow } from '../api/shift.ts';
import { sessionLine } from '../alerts/shift.ts';
import { BTN } from './btn.ts';

type Load = { kind: 'loading' } | { kind: 'ok'; rows: SessionRow[] } | { kind: 'failed'; text: string };

// Sessions list (3.10): date, length, mode and alert count. Part 29.7: a centered pop-up like Settings, drawn in document.body (so the header can not clip it), closed by its button, Escape or a press on the dim area.
export default function SessionsPanel({ api, onClose }: { api: Api; onClose: () => void }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' }), closeRef = useRef<HTMLButtonElement>(null);
  const run = useCallback(async () => {
    setLoad({ kind: 'loading' });
    const r = await getSessions(api);
    setLoad(r.kind === 'ok' ? { kind: 'ok', rows: r.body } : { kind: 'failed', text: r.kind === 'auth' ? 'Not signed in. Log in again.' : 'The host did not answer. Try again.' });
  }, [api]);
  useEffect(() => { void run(); }, [run]);
  useEffect(() => { closeRef.current?.focus(); }, []);
  return createPortal(
    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <section aria-label="Sessions" className="max-h-[88dvh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div><h2 className="text-2xl font-bold tracking-tight">Sessions</h2><p className="mt-1 text-base text-dim">Date, length, mode and alert count of each monitoring session.</p></div>
          <button ref={closeRef} type="button" className={BTN} onClick={onClose}>Close sessions</button>
        </div>
        {load.kind === 'loading' && <p className="text-base">Loading sessions...</p>}
        {load.kind === 'failed' && <p role="status" className="text-base font-semibold">{load.text} <button type="button" className={BTN} onClick={() => { void run(); }}>Try again</button></p>}
        {load.kind === 'ok' && (load.rows.length === 0 ? <p className="text-base">No sessions yet.</p> : (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full text-left text-base">
              <thead className="bg-surface-2"><tr><th className="px-3 py-2 text-sm font-semibold text-dim">Date (Manila)</th><th className="px-3 py-2 text-sm font-semibold text-dim">Length</th><th className="px-3 py-2 text-sm font-semibold text-dim">Mode</th><th className="px-3 py-2 text-sm font-semibold text-dim">Alerts</th><th className="px-3 py-2 text-sm font-semibold text-dim">Notes</th></tr></thead>
              <tbody>{load.rows.map(sessionLine).map((l) => <tr key={l.id} className="border-t border-line hover:bg-surface-2/60"><td className="px-3 py-2">{l.date}</td><td className="px-3 py-2">{l.length}</td><td className="px-3 py-2">{l.mode}</td><td className="px-3 py-2">{l.alerts}</td><td className="px-3 py-2">{l.notes}</td></tr>)}</tbody>
            </table>
          </div>
        ))}
      </section>
    </div>, document.body);
}
