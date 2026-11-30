import { useMemo, useState, type ReactNode } from 'react';
import type { Api } from '../api/actions.ts';
import type { EndBody } from '../api/shift.ts';
import { openItems } from '../alerts/shift.ts';
import { liveStore, useLive } from '../store/live.ts';
import { readToken } from '../store/token.ts';
import { loadWearers } from '../store/wearers.ts';
import { authFetch } from '../api/authfetch.ts';
import EndShiftDialog from './EndShiftDialog.tsx';
import Chips from './Chips.tsx';
import SessionsPanel from './SessionsPanel.tsx';
import SettingsPanel from './SettingsPanel.tsx'; // S8-2b: firefighters and who wears the jacket
import ShiftSummary from './ShiftSummary.tsx';
import { BTN } from './btn.ts';

const GHOST = 'inline-flex min-h-11 items-center rounded-xl px-3.5 text-lg font-semibold text-muted hover:bg-surface-2 hover:text-fg aria-expanded:bg-surface-2 aria-expanded:text-fg disabled:opacity-50'; // S7-10/S7-11: Sessions, Settings and Log out are secondary (outlined dark); End shift is the one accent button
const PRIMARY = 'inline-flex min-h-11 items-center rounded-xl bg-accent px-5 text-lg font-bold text-canvas shadow-[0_6px_20px_-8px_rgba(140,180,255,0.7)] hover:brightness-110 disabled:opacity-50';
const Ico = ({ d }: { d: string }) => <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 shrink-0"><path d={d} /></svg>;

// ADR 0085: End shift ended monitoring on the host. This screen follows at once (the system message of the host says the same to the other screens): the new session id, no label, not monitoring.
// The Shell sees the new session id and hands back the siren and clears the jacket confirmation.
const endedShift = (b: EndBody) => liveStore.setState((s) => ({ monitoringActive: false, ...(s.session ? { session: { ...s.session, session_id: b.new_session_id, session_label: null } } : {}) }));
export const defaultApi = (fetchFn?: typeof fetch): Api => ({ fetchFn: fetchFn ?? authFetch, getToken: readToken });

// The top strip (3.10): the Sessions list and End shift open from here, not from the main screen. The chips of minimized alerts and the LIVE or TEST word sit here too (P22d-1).
// mute (ADR 0085): the Mute control, the first button of the row; the Shell passes it, a TopStrip without a sound gate has none.
// controls (top-controls): Start monitoring (or Siren ON) and the jacket check, the first items of the top-right group.
export default function TopStrip({ fetchFn, onLogout, mute, controls, children }: { fetchFn?: typeof fetch; onLogout?: () => Promise<void>; mute?: ReactNode; controls?: ReactNode; children?: ReactNode }) {
  const api = useMemo(() => defaultApi(fetchFn), [fetchFn]);
  const session = useLive((s) => s.session), monitoring = useLive((s) => s.monitoringActive), alerts = useLive((s) => s.alerts), episodes = useLive((s) => s.episodes), nodes = useLive((s) => s.nodes);
  const [sessions, setSessions] = useState(false), [settings, setSettings] = useState(false), [ending, setEnding] = useState(false), [ended, setEnded] = useState<EndBody | null>(null);
  const [confirmOut, setConfirmOut] = useState(false), [outBusy, setOutBusy] = useState(false); // Log out asks once: it stops monitoring on this screen
  const items = useMemo(() => openItems(alerts, episodes, nodes), [alerts, episodes, nodes]);
  return (
    <>
      <nav aria-label="Session" className="flex flex-col gap-y-2 px-5 py-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4">
        <span className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-accent text-base font-bold text-canvas">PPE</span>
          <span className="text-2xl font-bold tracking-tight">{session ? (session.session_label ?? `Session ${session.session_id}`) : 'No session'}</span>
          {session && <span data-testid="mode-word" className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-0.5 text-lg font-bold text-fg"><span aria-hidden="true" className={session.mode === 'LIVE' ? 'size-2 rounded-full bg-emerald-400' : 'size-2 rounded-full bg-dim'} />{session.mode === 'LIVE' ? 'LIVE' : 'TEST'}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-2 lg:ml-auto lg:justify-end">
          {controls}
          {mute}
          <button type="button" className={GHOST} aria-expanded={sessions} onClick={() => setSessions((v) => !v)}><Ico d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />Sessions</button>
          <button type="button" className={GHOST} aria-expanded={settings} onClick={() => setSettings((v) => !v)}><Ico d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />Settings</button>
          <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-line sm:block" /><button type="button" className={PRIMARY} disabled={!monitoring} title={monitoring ? undefined : 'Start monitoring first'} onClick={() => setEnding(true)}>End shift</button>
          {onLogout && !confirmOut && <button type="button" className={GHOST} onClick={() => setConfirmOut(true)}><Ico d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />Log out</button>}
          {onLogout && confirmOut && (
            <span role="group" aria-label="Confirm log out" className="flex flex-wrap items-center gap-2">
              <span className="text-lg">This screen stops monitoring.</span>
              <button type="button" className={BTN} disabled={outBusy} onClick={() => { setOutBusy(true); void onLogout(); }}>Yes, log out</button>
              <button type="button" className={GHOST} disabled={outBusy} onClick={() => setConfirmOut(false)}>Cancel</button>
            </span>
          )}
        </span>
      </nav>
      <Chips />
      {children}
      {sessions && <SessionsPanel api={api} onClose={() => setSessions(false)} />}
      {settings && <SettingsPanel api={api} onClose={() => setSettings(false)} />}
      {ended && <ShiftSummary key={ended.closed_session_id} api={api} closedId={ended.closed_session_id} backupOk={ended.backup_ok} onClose={() => setEnded(null)} />}
      {ending && <EndShiftDialog api={api} sessionId={session?.session_id ?? null} items={items} onClose={() => setEnding(false)} onEnded={(b) => { setEnding(false); setEnded(b); endedShift(b); void loadWearers(api); }} />}
    </>
  );
}
