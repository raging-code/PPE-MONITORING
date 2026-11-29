import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';
import { useLive } from '../store/live.ts';

const btn = 'min-h-11 rounded-xl bg-accent px-4 text-lg font-bold text-canvas hover:brightness-110 disabled:opacity-50';
const ghost = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-lg font-bold text-fg hover:bg-surface-3 disabled:opacity-50';
const SYNC_MS = 5000; // how often the host's mute is read, so every screen agrees and a mute that ran out is lifted here too

// S7-9, S7-10, S7-12 (ADRs 0079, 0080, 0082): Mute is always on the right of the sound bar, whatever the siren is doing, and asks to confirm first, so a stray click while
// testing does not silence a real alarm by accident. It mutes ALL alarms: the siren of this page and the alarm of the host laptop. A mute lasts at most 15 minutes (the host lifts it),
// and the bar counts it down. Before Start monitoring it can already be pressed: the siren then starts muted.
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function MuteControl({ gate, muted, endsAt }: { gate: Gate; muted: boolean; endsAt: number | null }) {
  const [asking, setAsking] = useState(false), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!muted) return; setNow(Date.now()); const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, [muted, endsAt]);
  if (muted) {
    const left = endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
    return (
      <span className="ml-auto flex items-center gap-3 rounded-2xl border border-line bg-surface-2 py-1 pl-4 pr-1 font-semibold">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="m22 9-6 6M16 9l6 6" /></svg>
        <span>Alarms muted{left !== null && <span className="font-normal text-muted"> · {clock(left)} left</span>}</span>
        <button type="button" className={btn} onClick={() => gate.unmute()}>Unmute</button>
      </span>
    );
  }
  if (asking) {
    return (
      <span role="group" aria-label="Confirm mute" className="ml-auto flex flex-wrap items-center gap-2 font-semibold">
        Mute all alarms? The host and this page go quiet for up to 15 minutes.
        <button type="button" className={btn} onClick={() => { gate.mute(); setAsking(false); }}>Yes, mute</button>
        <button type="button" className={ghost} onClick={() => setAsking(false)}>Cancel</button>
      </span>
    );
  }
  return <button type="button" className={`${ghost} ml-auto`} onClick={() => setAsking(true)}>Mute alarms</button>;
}

// Sound and screen state (design 3.7, 3.9): Start monitoring, Siren ON or SIREN OFF, which tab plays, the wake lock and the hidden-tab notice.
// before: a step shown ahead of the buttons while the siren is locked (the jacket check of ADR 0072); startBlocked keeps Start monitoring off until it is done.
// S7-10: one compact row (state and buttons on the left, Mute on the right); the jacket check, notices and messages wrap onto rows of their own below it.
export default function AudioBar({ gate, before, startBlocked }: { gate: Gate; before?: ReactNode; startBlocked?: boolean }) {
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
      {view !== 'other' && <MuteControl gate={gate} muted={g.muted} endsAt={g.muteEndsAt} />}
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
