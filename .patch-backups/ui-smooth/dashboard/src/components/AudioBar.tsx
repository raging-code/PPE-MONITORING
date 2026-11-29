import { useEffect, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';
import { useLive } from '../store/live.ts';
import MuteControl from './MuteControl.tsx';

const btn = 'min-h-11 rounded-xl bg-accent px-4 text-lg font-bold text-canvas hover:brightness-110 disabled:opacity-50';
const SYNC_MS = 5000; // how often the host's mute is read, so every screen agrees and a mute that ran out is lifted here too

// Sound and screen state (design 3.7, 3.9): Start monitoring, Siren ON or SIREN OFF, which tab plays, the wake lock and the hidden-tab notice.
// before: a step shown ahead of the buttons while the siren is locked (the jacket check of ADR 0072); startBlocked keeps Start monitoring off until it is done.
// S7-10: one compact row (state and buttons on the left); the jacket check, notices and messages wrap onto rows of their own below it.
// ADR 0085: Mute lives in the top strip next to Sessions, Settings, End shift and Log out. showMute (default true) keeps it here only where there is no top strip (the NO LIVE DATA screen).
export default function AudioBar({ gate, before, startBlocked, showMute = true }: { gate: Gate; before?: ReactNode; startBlocked?: boolean; showMute?: boolean }) {
  const g = useStore(gate.store), view = sirenView(g), monitoring = useLive((s) => s.monitoringActive); // monitoring: the host is already monitoring (this page was reloaded, or opened on a second screen)
  useEffect(() => { void gate.syncMute(); const h = setInterval(() => { void gate.syncMute(); }, SYNC_MS); return () => clearInterval(h); }, [gate]);
  return (
    <section aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-canvas/60 px-5 py-2 text-lg text-fg">
      {view === 'locked' && monitoring && <button type="button" className={btn} onClick={() => void gate.startMonitoring()}>SIREN OFF: click to enable</button>}
      {view === 'locked' && !monitoring && (
        <>
          <p className="flex items-center gap-2 font-semibold"><span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />Browser siren off: click Start monitoring</p>
          <button type="button" className={btn} disabled={!!startBlocked} onClick={() => void gate.startMonitoring()}>Start monitoring</button>
          {startBlocked && <p className="text-muted">Confirm who wears the jackets first.</p>}
        </>
      )}
      {view === 'on' && <p className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 font-semibold"><span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-400" />Siren ON</p>}
      {view === 'off' && <button type="button" className={btn} onClick={() => void gate.enable()}>SIREN OFF: click to enable</button>}
      {view === 'other' && <p className="font-semibold">Sound in another tab</p>}
      {view === 'locked' && !monitoring && before}
      {showMute && <span className="ml-auto"><MuteControl gate={gate} /></span>}
      {g.started && g.wakeLost && <p className="font-semibold">Screen may sleep</p>}
      {g.msg && <p role="alert">{g.msg}</p>}
      {g.muteMsg && <p role="alert" className="font-semibold">{g.muteMsg}</p>}
      {g.hiddenReturn && (
        <p role="alert" className="flex items-center gap-3 font-semibold">
          Dashboard was hidden: alarms may have been delayed
          <button type="button" className={btn} onClick={() => gate.dismissHidden()}>Dismiss</button>
        </p>
      )}
    </section>
  );
}
