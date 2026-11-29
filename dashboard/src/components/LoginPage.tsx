import { useEffect, useState } from 'react';
import type { LoginResult } from '../api/login.ts';

const MESSAGES: Record<string, string> = {
  origin: 'The host refused this page address. Open http://127.0.0.1:8420.',
  unreachable: 'Host not reachable.',
};
const PIN_OK = /^\d{6,12}$/; // the host takes 6 to 12 digits (ADR 0056)
const LONG_WAIT_S = 60; // a wait this long is the 15-minute lock, not the 1 to 5 s delay
const FIELD = 'min-h-12 rounded-xl border border-line bg-canvas px-4 text-base font-normal text-fg focus:border-accent focus:outline-none';
const PRIMARY = 'min-h-12 rounded-xl bg-accent px-4 text-base font-bold text-canvas shadow-[0_10px_28px_-10px_rgba(140,180,255,0.75)] hover:brightness-110 disabled:opacity-50 disabled:shadow-none';
const LINK = 'min-h-11 self-start text-base font-semibold text-accent underline-offset-4 hover:underline';

type Mode = 'pin' | 'token';
export interface LoginPageProps {
  onLogin: (token: string) => Promise<LoginResult>; // the operator token (admin and break-glass)
  onPinLogin: (name: string, pin: string, remember: boolean) => Promise<LoginResult>;
}

export default function LoginPage({ onLogin, onPinLogin }: LoginPageProps) {
  const [mode, setMode] = useState<Mode>('pin');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [remember, setRemember] = useState(false); // off by default (ADR 0056)
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const h = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(h);
  }, [wait]);

  const switchTo = (m: Mode) => { setMode(m); setMsg(null); setWait(0); setPin(''); setToken(''); };

  const failed = (r: Exclude<LoginResult, { kind: 'ok' }>) => {
    if (r.kind !== 'rejected') { setMsg(r.kind === 'error' ? 'Login failed (status ' + r.status + ').' : MESSAGES[r.kind]); return; }
    const s = r.retryAfterS;
    if (mode === 'token') setMsg('Token not accepted' + (s !== null ? '. Wait ' + s + ' s before trying again.' : '.'));
    else if (s !== null && s >= LONG_WAIT_S) setMsg('Too many wrong PINs. Try again in ' + Math.ceil(s / 60) + ' min, or sign in with the admin token.');
    else setMsg('Name or PIN not accepted' + (s !== null ? '. Wait ' + s + ' s before trying again.' : '.'));
    setWait(Math.ceil(s ?? 0));
  };

  const submit = async () => {
    setBusy(true);
    const r = mode === 'pin' ? await onPinLogin(name.trim(), pin, remember) : await onLogin(token.trim());
    setBusy(false);
    setPin(''); // the PIN is never kept on screen after an attempt
    if (r.kind === 'ok') return;
    failed(r);
  };

  const ready = mode === 'pin' ? name.trim() !== '' && PIN_OK.test(pin) : token.trim() !== '';

  return (
    <main className="panel mx-auto mt-[12dvh] flex w-full max-w-md flex-col gap-6 rounded-[28px] border border-line p-9 shadow-2xl">
      <div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-accent text-base font-bold text-canvas">PPE</span><div><h1 className="text-2xl font-bold tracking-tight">PPE Monitoring</h1><p className="text-sm text-dim">Sign in to open the monitoring screen.</p></div></div>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {mode === 'pin' ? (
          <>
            <label className="flex flex-col gap-2 text-sm font-semibold text-dim" htmlFor="name">
              Name
              <input id="name" type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
            </label>
            <div className="flex flex-col gap-2">
              <label htmlFor="pin" className="text-sm font-semibold text-dim">PIN</label>
              <input id="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={12} aria-describedby="pin-hint" value={pin}
                onChange={(e) => setPin(e.target.value)} className={FIELD} />
              <span id="pin-hint" className="text-sm text-dim">6 to 12 digits</span>
            </div>
            <label className="flex min-h-11 items-start gap-3" htmlFor="remember">
              <input id="remember" type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-1 size-5 accent-accent" />
              <span>
                Remember me on this browser
                <span className="block text-sm text-dim">Stays signed in after the browser is closed. Do not tick this on a shared station.</span>
              </span>
            </label>
          </>
        ) : (
          <label className="flex flex-col gap-2 text-sm font-semibold text-dim" htmlFor="token">
            Token
            <input id="token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} className={FIELD} />
          </label>
        )}
        <button type="submit" disabled={busy || wait > 0 || !ready} className={PRIMARY}>Sign in</button>
      </form>
      {msg && <p role="status" className="text-red-300">{msg}</p>}
      <button type="button" className={LINK} onClick={() => switchTo(mode === 'pin' ? 'token' : 'pin')}>
        {mode === 'pin' ? 'Use the admin token instead' : 'Sign in with name and PIN'}
      </button>
    </main>
  );
}
