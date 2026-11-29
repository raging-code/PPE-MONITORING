// REST actions of design 3.8: Acknowledge an alert, Acknowledge an episode, Resolve an episode. Bearer token on every call.
// Each call returns one outcome, so the caller decides about retries; nothing here throws.
export const RESOLVE_REASONS = ['rescued', 'false_alarm', 'device_removed'] as const;
export type ResolveReason = (typeof RESOLVE_REASONS)[number];
export const REASON_LABEL: Record<ResolveReason, string> = { rescued: 'Rescued', false_alarm: 'False alarm', device_removed: 'Device removed' };

export type ActionResult<T> =
  | { kind: 'ok'; body: T }
  | { kind: 'gone' } // 404: the host has no such alert or episode
  | { kind: 'conflict'; code?: string; retryAfterS?: number | null } // 409: STATE_CONFLICT (already in the target state) or RECOVERING (End shift while the host recovers)
  | { kind: 'bad'; status: number; detail: string } // 400 or 422: the request itself was refused
  | { kind: 'auth' } // 401 or 403: retrying cannot help
  | { kind: 'retry' }; // network failure or 5xx: worth another try

export interface AckBody { acknowledged_ts: number }
export interface ResolveBody { resolved_ts: number; resolve_reason: ResolveReason; latch_still_set: boolean }
export interface Api { fetchFn: typeof fetch; getToken: () => string | null }

// One call, one outcome. GET sends only the token; POST sends the JSON body too.
export async function request<T>(api: Api, method: 'GET' | 'POST', path: string, body?: unknown): Promise<ActionResult<T>> {
  let res: Response;
  try {
    const auth = { Authorization: `Bearer ${api.getToken() ?? ''}` };
    res = await api.fetchFn(path, method === 'GET' ? { method, headers: auth } : { method, headers: { 'Content-Type': 'application/json', ...auth }, body: JSON.stringify(body) });
  } catch {
    return { kind: 'retry' };
  }
  let j: Record<string, unknown> = {};
  try { j = await res.json(); } catch { /* an empty body is handled by status */ }
  if (res.status === 200) return { kind: 'ok', body: j as T };
  if (res.status === 401 || res.status === 403) return { kind: 'auth' };
  if (res.status === 404) return { kind: 'gone' };
  if (res.status === 409) return { kind: 'conflict', code: typeof j.error_code === 'string' ? j.error_code : undefined, retryAfterS: typeof j.retry_after_s === 'number' ? j.retry_after_s : null };
  if (res.status === 400 || res.status === 422) return { kind: 'bad', status: res.status, detail: String(j.detail ?? 'refused') };
  return { kind: 'retry' };
}
const post = <T,>(api: Api, path: string, body: unknown) => request<T>(api, 'POST', path, body);
export const postAlertAck = (api: Api, id: number) => post<AckBody>(api, `/api/alerts/${id}/ack`, {});
export const postEpisodeAck = (api: Api, id: number) => post<AckBody>(api, `/api/episodes/${id}/ack`, {});
export const postResolve = (api: Api, id: number, reason: ResolveReason) => post<ResolveBody>(api, `/api/episodes/${id}/resolve`, { reason });

// Words for the Resolve outcome. The latch stays set after Resolve: only the jacket CANCEL clears it (3.3).
export function resolveMessage(r: ActionResult<ResolveBody>): string {
  switch (r.kind) {
    case 'ok': return r.body.latch_still_set ? 'Resolved. The jacket latch is still set: only the CANCEL button on the jacket clears it.' : 'Resolved.';
    case 'conflict': return 'Already resolved.';
    case 'gone': return 'Episode not found on the host.';
    case 'bad': return `Not accepted: ${r.detail}`;
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': return 'The host did not answer. Try again.';
  }
}

// POST /api/dashboard-outage (design 3.8): the page reports a NO LIVE DATA period after the host answers again. Times are UTC ms.
export interface OutageBody { started_ts: number; ended_ts: number; duration_s: number }
export const postOutage = (api: Api, b: OutageBody) => post<{ logged: boolean }>(api, '/api/dashboard-outage', b);

// S7-12 (ADR 0082): the mute of the HOST alarm (the laptop speaker). GET reads it, POST sets it (not a toggle). A mute lasts at most 15 minutes on the host.
export interface HostMuteBody { muted: boolean; seconds_left: number }
export const getHostMute = (api: Api) => request<HostMuteBody>(api, 'GET', '/api/audio');
export const postHostMute = (api: Api, muted: boolean) => post<HostMuteBody>(api, '/api/audio/mute', { muted });

// POST /api/session/start (design 3.8): records Start monitoring. Repeating it is safe: the host answers 200 and changes nothing.
export const postSessionStart = (api: Api) => post<{ session_id: number; started_ts: number; mode: string; monitoring_active: boolean }>(api, '/api/session/start', {});

// POST /api/system-banners/{kind}/ack (design 3.8): only host_gap and logging_fault are accepted; 409 means already acknowledged.
export const postBannerAck = (api: Api, kind: string) => post<{ kind: string; acknowledged_ts: number }>(api, `/api/system-banners/${kind}/ack`, {});

// POST /api/replay/pause (ADR 0061, S7-5b): sets the state of a REPLAY host, it does not toggle, so a double click or a retry is harmless. 409 RECOVERING: the replay has not started; 409 STATE_CONFLICT: not a REPLAY host, or the replay has finished.
export interface ReplayBody { paused: boolean; finished: boolean }
export const postReplayPause = (api: Api, paused: boolean) => post<ReplayBody>(api, '/api/replay/pause', { paused });

// POST /api/replay/speed (ADR 0064, S7-7b): sets the speed (1, 4 or 16), it does not step, so a retry or a second tab changes nothing more; allowed while paused. Same 409 and 401 answers as pause; 422 for another value.
export interface ReplaySpeedBody { speed: number; paused: boolean; finished: boolean }
export const postReplaySpeed = (api: Api, speed: number) => post<ReplaySpeedBody>(api, '/api/replay/speed', { speed });
