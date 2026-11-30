import { useEffect, useRef, useState } from 'react';
import { CONSTANTS } from '../gen/constants.ts';
import { liveStore, useLive } from '../store/live.ts';
import type { Controller } from '../store/controller.ts';
import { readToken } from '../store/token.ts';
import type { Bridge } from '../worker/bridge.ts';
import { postLogin, postLogout, postPinLogin } from '../api/login.ts';
import LoginPage from './LoginPage.tsx';
import LiveScreen from './LiveScreen.tsx';
import NoLiveData from './NoLiveData.tsx';
import { useWd } from '../store/watchdog.ts';
import { useAudio } from '../audio/siren.ts'; // P22c-2: the gate and its bar
import type { Gate } from '../audio/gate.ts';
import AudioBar from './AudioBar.tsx'; // P22c-3: banners next
import MuteControl from './MuteControl.tsx'; // ADR 0085: Mute is in the top strip
import { ModeBar } from './SystemBanners.tsx'; // P22c-4: top strip next
import ReplayBar from './ReplayBar.tsx'; // S7-5b: Pause and Resume of a REPLAY host
import AlertPopup from './AlertPopup.tsx'; // part 1: new alerts pop up and can be closed
import SimPanel from './SimPanel.tsx'; // simulation tester: the floating SIM button (SIMULATOR hosts only)
import TopStrip, { defaultApi } from './TopStrip.tsx';
import WearerConfirm from './WearerConfirm.tsx'; // S8-3b: who wears each jacket, before Start monitoring
import { resetWearers, startBlocked, unconfirmWearers, useWearers } from '../store/wearers.ts';

export interface ShellProps {
  controller: Pick<Controller, 'start' | 'login'> & Partial<Pick<Controller, 'logout'>>; // logout: the Log out button shows only when there is one
  bridge: Pick<Bridge, 'init'>;
  silence?: () => void; // Silence 60 s of the NO LIVE DATA siren, sent to the worker
  fetchFn?: typeof fetch;
  gate?: Gate; // Start monitoring (P22c-2, ADR 0083)
}

// True once active has been true for ms without a break.
function useActiveFor(active: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) { setLate(false); return; }
    const h = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(h);
  }, [active, ms]);
  return late;
}

export default function Shell({ controller, bridge, silence, fetchFn, gate }: ShellProps) {
  const conn = useLive((s) => s.conn);
  const staleS = useLive((s) => Number(s.constants.dashboard_stale_s ?? CONSTANTS.dashboard_stale_s));
  const noData = useActiveFor(conn === 'CONNECTING', staleS * 1000);
  const wd = useWd((s) => s), unlocked = useAudio((s) => s.unlocked), blocked = useWearers(startBlocked), sessionId = useLive((s) => s.session?.session_id ?? null), lastSession = useRef<number | null>(null);
  const bar = gate ? <AudioBar gate={gate} before={<WearerConfirm api={defaultApi(fetchFn)} />} startBlocked={blocked} /> : null; // no top strip here (NO LIVE DATA): Mute stays on the bar
  const barControls = gate ? <AudioBar gate={gate} part="controls" before={<WearerConfirm api={defaultApi(fetchFn)} />} startBlocked={blocked} /> : null; // top right of the header, left of Mute
  const barNotices = gate ? <AudioBar gate={gate} part="notices" /> : null; // a row under the header, only while there is a message

  useEffect(() => {
    controller.start(); // opens /ws when a token is stored, otherwise shows Login
    const token = readToken(); // sessionStorage, or localStorage after "remember me"
    if (token) bridge.init(token); // reload: the worker needs the token again
  }, [controller, bridge]);

  // The host sends monitoring_active only in the snapshot, so a Start monitoring that this screen just made is copied into the live state here: End shift and the sound bar then agree with the host at once.
  useEffect(() => gate?.store.subscribe((s, prev) => { if (s.hostOn && !prev.hostOn) liveStore.setState({ monitoringActive: true }); }), [gate]);

  // ADR 0085: End shift (pressed here or on another screen) opens a new session, and the host's monitoring ends with the old one. This page hands back the siren and the screen lock, and the jacket
  // confirmation of the old shift is forgotten, so the bar asks for Start monitoring and for who wears each jacket again. The first session id seen is not a change.
  useEffect(() => {
    const prev = lastSession.current; lastSession.current = sessionId;
    if (prev !== null && sessionId !== null && prev !== sessionId) { gate?.endShift(); unconfirmWearers(); }
  }, [sessionId, gate]);

  const onLogin = async (token: string) => {
    const r = await postLogin(token, fetchFn);
    if (r.kind === 'ok') { controller.login(token); bridge.init(token); }
    return r;
  };

  // The PIN form (ADR 0056): the host answers with a session token, which is kept and used exactly like the operator token.
  const onPinLogin = async (name: string, pin: string, remember: boolean) => {
    const r = await postPinLogin(name, pin, remember, fetchFn);
    if (r.kind === 'ok' && r.sessionToken) { controller.login(r.sessionToken, remember); bridge.init(r.sessionToken); }
    return r;
  };
  // Log out: the host ends the login session (best effort), then this page forgets the token, stops the sockets and shows Login.
  const logout = controller.logout;
  const onLogout = logout ? async () => {
    const token = readToken();
    if (token) await postLogout(token, fetchFn);
    gate?.release();
    resetWearers();
    logout();
  } : undefined;

  if (conn === 'LOGIN') return <LoginPage onLogin={onLogin} onPinLogin={onPinLogin} />;
  if (conn === 'FORBIDDEN') return <main className="p-8 text-xl">The host refused this page address. Open http://127.0.0.1:8420.</main>;
  if (conn === 'CONNECTING') return noData || wd.noData ? <NoLiveData sirenOn={wd.sirenOn} silenced={wd.noData && !wd.sirenOn} unlocked={unlocked} onSilence={silence} extra={bar} /> : <main className="p-8 text-xl">Connecting to the host...</main>;
  // The worker's verdict covers a quiet /ws/tick or a quiet data socket while this page still looks connected: the red screen goes over the live screen.
  // Layout (part 29.7): one page scroll. The frame is at least a window high and grows with its content; the header (buttons, mode bar, sound bar) is not capped and the tray is not capped,
  // so the whole page, top bar included, scrolls together. System banners are listed in the Alerts tab, and a sticky strip shows the worst open item on the Dashboard tab.
  return <div data-testid="frame" className="enter-fade flex min-h-dvh flex-col text-fg">{!wd.noData && <header data-testid="top" className="relative z-30 border-b border-line bg-surface/85 backdrop-blur"><TopStrip fetchFn={fetchFn} onLogout={onLogout} mute={gate ? <MuteControl gate={gate} /> : undefined} controls={barControls}><ModeBar /><ReplayBar />{barNotices}</TopStrip></header>}<LiveScreen chipsInStrip fetchFn={fetchFn} />{!wd.noData && <AlertPopup />}{wd.noData && <NoLiveData sirenOn={wd.sirenOn} silenced={!wd.sirenOn} unlocked={unlocked} onSilence={silence} extra={bar} />}<SimPanel /></div>;
}
