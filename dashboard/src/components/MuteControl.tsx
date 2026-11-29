import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';

const SOLID = 'inline-flex min-h-11 items-center rounded-xl bg-accent px-4 text-lg font-bold text-canvas hover:brightness-110 disabled:opacity-50';
const GHOST = 'inline-flex min-h-11 items-center rounded-xl border border-line bg-surface-2 px-4 text-lg font-bold text-fg hover:bg-surface-3 disabled:opacity-50';

// S7-9, S7-10, S7-12 (ADRs 0079, 0080, 0082), moved to the top strip by ADR 0085: Mute is next to Sessions, Settings, End shift and Log out, whatever the siren is doing, and asks to confirm first,
// so a stray click while testing does not silence a real alarm by accident. It mutes ALL alarms: the siren of this page and the alarm of the host laptop. A mute lasts at most 15 minutes (the host
// lifts it), and the control counts it down. Before Start monitoring it can already be pressed: the siren then starts muted. Hidden only while another tab owns the sound.
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export default function MuteControl({ gate }: { gate: Gate }) {
  const g = useStore(gate.store), muted = g.muted, endsAt = g.muteEndsAt;
  const [asking, setAsking] = useState(false), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!muted) return; setNow(Date.now()); const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, [muted, endsAt]);
  if (sirenView(g) === 'other') return null;
  if (muted) {
    const left = endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
    return (
      <span className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 py-1 pl-4 pr-1 text-lg font-semibold">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="m22 9-6 6M16 9l6 6" /></svg>
        <span>Alarms muted{left !== null && <span className="font-normal text-muted"> · {clock(left)} left</span>}</span>
        <button type="button" className={SOLID} onClick={() => gate.unmute()}>Unmute</button>
      </span>
    );
  }
  if (asking) {
    return (
      <span role="group" aria-label="Confirm mute" className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        Mute all alarms? The host and this page go quiet for up to 15 minutes.
        <button type="button" className={SOLID} onClick={() => { gate.mute(); setAsking(false); }}>Yes, mute</button>
        <button type="button" className={GHOST} onClick={() => setAsking(false)}>Cancel</button>
      </span>
    );
  }
  return <button type="button" className={GHOST} onClick={() => setAsking(true)}>Mute alarms</button>;
}
