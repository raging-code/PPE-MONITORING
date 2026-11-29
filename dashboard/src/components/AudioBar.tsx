import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';

const btn = 'min-h-11 rounded-lg bg-accent px-4 text-base font-bold text-canvas disabled:opacity-50';
const ghost = 'min-h-11 rounded-lg border border-slate-600 bg-surface-2 px-4 text-base font-bold text-fg disabled:opacity-50';

// S7-9/S7-10 (ADRs 0079, 0080): Mute is always on the right of the sound bar, whatever the siren is doing, and asks to confirm first, so a stray click
// while testing does not silence a real alarm by accident. Before Start monitoring it can already be pressed: the siren then starts muted.
function MuteControl({ gate, muted }: { gate: Gate; muted: boolean }) {
  const [asking, setAsking] = useState(false);
  if (muted) {
    return <span className="ml-auto flex items-center gap-3 font-semibold">Siren muted<button type="button" className={btn} onClick={() => gate.unmute()}>Unmute</button></span>;
  }
  if (asking) {
    return (
      <span role="group" aria-label="Confirm mute" className="ml-auto flex flex-wrap items-center gap-2 font-semibold">
        Mute the siren? It stays muted until you unmute it.
        <button type="button" className={btn} onClick={() => { gate.mute(); setAsking(false); }}>Yes, mute</button>
        <button type="button" className={ghost} onClick={() => setAsking(false)}>Cancel</button>
      </span>
    );
  }
  return <button type="button" className={`${ghost} ml-auto`} onClick={() => setAsking(true)}>Mute siren</button>;
}

// Sound and screen state (design 3.7, 3.9): Test sound and Start monitoring, Siren ON or SIREN OFF, which tab plays, the wake lock and the hidden-tab notice.
// before: a step shown ahead of the buttons while the siren is locked (the jacket check of ADR 0072); startBlocked keeps Start monitoring off until it is done.
// S7-10: one compact row (state and buttons on the left, Mute on the right); the jacket check, notices and messages wrap onto rows of their own below it.
export default function AudioBar({ gate, before, startBlocked }: { gate: Gate; before?: ReactNode; startBlocked?: boolean }) {
  const g = useStore(gate.store), view = sirenView(g);
  return (
    <section aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-canvas px-4 py-2 text-base text-fg">
      {view === 'locked' && (
        <>
          <p className="font-semibold">Browser siren off: click Start monitoring</p>
          <button type="button" className={ghost} onClick={() => void gate.testSound()}>Test sound</button>
          <button type="button" className={btn} disabled={!g.tested || !!startBlocked} onClick={() => void gate.startMonitoring()}>Start monitoring</button>
          {!g.tested && <p>Play the test sound first.</p>}
          {startBlocked && <p>Confirm who wears the jackets first.</p>}
        </>
      )}
      {view === 'on' && <p className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 font-semibold"><span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-400" />Siren ON</p>}
      {view === 'off' && <button type="button" className={btn} onClick={() => void gate.enable()}>SIREN OFF: click to enable</button>}
      {view === 'other' && <p className="font-semibold">Sound in another tab</p>}
      {view !== 'other' && <MuteControl gate={gate} muted={g.muted} />}
      {view === 'locked' && before}
      {g.started && g.wakeLost && <p className="font-semibold">Screen may sleep</p>}
      {g.msg && <p role="alert">{g.msg}</p>}
      {g.hiddenReturn && (
        <p role="alert" className="flex items-center gap-3 font-semibold">
          Dashboard was hidden: alarms may have been delayed
          <button type="button" className={btn} onClick={() => gate.dismissHidden()}>Dismiss</button>
        </p>
      )}
    </section>
  );
}
