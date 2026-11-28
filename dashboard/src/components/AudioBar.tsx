import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';

const btn = 'min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white disabled:opacity-50';

// S7-9 (ADR 0079): Mute asks to confirm first, so a stray click while testing does not silence a real alarm by accident.
function SirenOn({ gate }: { gate: Gate }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span role="group" aria-label="Confirm mute" className="flex flex-wrap items-center gap-2 font-semibold">
        Mute the siren? It stays muted until you unmute it.
        <button type="button" className={btn} onClick={() => { gate.mute(); setAsking(false); }}>Yes, mute</button>
        <button type="button" className={btn} onClick={() => setAsking(false)}>Cancel</button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-3 font-semibold">Siren ON<button type="button" className={btn} onClick={() => setAsking(true)}>Mute</button></span>
  );
}

// Sound and screen state (design 3.7, 3.9): Test sound and Start monitoring, Siren ON or SIREN OFF, which tab plays, the wake lock and the hidden-tab notice.
// before: a step shown ahead of the buttons while the siren is locked (the jacket check of ADR 0072); startBlocked keeps Start monitoring off until it is done.
export default function AudioBar({ gate, before, startBlocked }: { gate: Gate; before?: ReactNode; startBlocked?: boolean }) {
  const g = useStore(gate.store), view = sirenView(g);
  return (
    <section aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center gap-3 border-b-2 border-slate-400 bg-slate-100 px-4 py-2 text-base text-slate-900">
      {view === 'locked' && (
        <>
          <p className="font-semibold">Browser siren off: click Start monitoring</p>
          {before}
          <button type="button" className={btn} onClick={() => void gate.testSound()}>Test sound</button>
          <button type="button" className={btn} disabled={!g.tested || !!startBlocked} onClick={() => void gate.startMonitoring()}>Start monitoring</button>
          {!g.tested && <p>Play the test sound first.</p>}
          {startBlocked && <p>Confirm who wears the jackets first.</p>}
        </>
      )}
      {view === 'on' && <SirenOn gate={gate} />}
      {view === 'muted' && (
        <p className="flex items-center gap-3 font-semibold">Siren muted<button type="button" className={btn} onClick={() => gate.unmute()}>Unmute</button></p>
      )}
      {view === 'off' && <button type="button" className={btn} onClick={() => void gate.enable()}>SIREN OFF: click to enable</button>}
      {view === 'other' && <p className="font-semibold">Sound in another tab</p>}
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
