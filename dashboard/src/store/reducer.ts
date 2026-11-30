// Pure state machine for the /ws data socket (design 3.8). No DOM, no timers, no socket.
// apply() returns resync = true when the message cannot be trusted (an increment before the
// snapshot, or a gap in srv_seq): the caller reconnects, and the host sends a snapshot first.
import type {
  AdvisoryMsg, AlertBody, Banners, EpisodeBody, MlMsg, NodeSnap, ReadingMsg, ReplayInfo, RosterRow, ServerMessage, SessionInfo,
} from '../gen/ws.ts';
import { appendPoint } from '../alerts/trend.ts';

export type Conn = 'CONNECTING' | 'LIVE' | 'LOGIN' | 'FORBIDDEN';

// What a reading carries beyond the snapshot's node record (P22d-1): the Details row and the stillness estimate of the side panel read it.
export interface ReadingDetail { posture: ReadingMsg['posture']; stillness_s: number; rssi: number | null; snr: number | null }

// Part 2: the latest ml message of a jacket (the CO forecast). Absent until the host sends one; the host has no model yet, so the side panel then says Untrained.
export type MlInfo = Pick<MlMsg, 'forecast_5min_ppm' | 'early_warning' | 'anomaly_unusual' | 'cohb_low' | 'cohb_high'> & { srv_ts: number };

export interface LiveState {
  conn: Conn;
  epoch: string | null;
  lastSeq: number;
  lastSrvTs: number | null;
  recovering: boolean;
  monitoringActive: boolean;
  session: SessionInfo | null;
  replay: ReplayInfo | null; // S7-5b (ADR 0062): speed, paused and finished of a REPLAY host; null on any other host
  roster: RosterRow[];
  nodes: Record<number, NodeSnap>;
  alerts: Record<number, AlertBody>;
  episodes: Record<number, EpisodeBody>;
  advisories: Record<number, Omit<AdvisoryMsg, 'v' | 'type' | 'srv_seq' | 'srv_ts'> & { srv_ts: number }>;
  coHistory: Record<string, number[][]>;
  detail: Record<number, ReadingDetail>;
  ml: Record<number, MlInfo>; // Part 2: the CO forecast per jacket
  banners: Banners | null;
  bannerAck: Record<string, number>;
  rejectedFrames: number;
  constants: Record<string, unknown>;
}

export function initialState(conn: Conn): LiveState {
  return {
    conn, epoch: null, lastSeq: -1, lastSrvTs: null, recovering: false, monitoringActive: false,
    session: null, replay: null, roster: [], nodes: {}, alerts: {}, episodes: {}, advisories: {}, coHistory: {}, detail: {}, ml: {},
    banners: null, bannerAck: {}, rejectedFrames: 0, constants: {},
  };
}

const byId = <T,>(rows: T[], key: (r: T) => number): Record<number, T> => {
  const out: Record<number, T> = {};
  for (const r of rows) out[key(r)] = r;
  return out;
};

export function apply(s: LiveState, m: ServerMessage): { state: LiveState; resync: boolean } {
  if (m.type === 'snapshot') {
    if (m.srv_seq !== 0) return { state: s, resync: true };
    return {
      resync: false,
      state: {
        conn: 'LIVE', epoch: m.epoch, lastSeq: 0, lastSrvTs: m.srv_ts, recovering: m.recovering,
        monitoringActive: m.monitoring_active, session: m.session, replay: m.replay ?? null, roster: m.roster,
        nodes: byId(m.nodes, (n) => n.node_id), alerts: byId(m.open_alerts, (a) => a.alert_id),
        episodes: byId(m.open_episodes, (e) => e.episode_id), advisories: {},
        coHistory: m.co_history_30m, detail: {}, ml: {}, banners: m.banners, bannerAck: {}, rejectedFrames: 0,
        constants: m.constants,
      },
    };
  }
  if (s.epoch === null || m.srv_seq !== s.lastSeq + 1) return { state: s, resync: true };
  const n: LiveState = { ...s, lastSeq: m.srv_seq, lastSrvTs: m.srv_ts };
  switch (m.type) {
    case 'reading': {
      const old = s.nodes[m.node_id];
      n.nodes = {
        ...s.nodes,
        [m.node_id]: {
          ...({ link_state: 'ok' as const, scba_correction: null, ...(old as Partial<NodeSnap> | undefined) }), node_id: m.node_id, alias: m.alias,
          last_rx_ts: m.rx_ts, co_ppm: m.co_ppm, temp_c: m.temp_c, hum_pct: m.hum_pct,
          motion_g: m.motion_g, bat_pct: m.bat_pct, scba: m.scba, mandown: m.mandown, level: m.level,
          status2: m.status2, flags: m.flags, id_mode: m.id_mode, status3: m.status3, status4: m.status4,
          co_validity: m.co_validity, co_reason: m.co_reason,
        },
      };
      n.detail = { ...s.detail, [m.node_id]: { posture: m.posture, stillness_s: m.stillness_s, rssi: m.rssi, snr: m.snr } };
      // The chart (3.2) follows live readings. An UNRELIABLE CO is not a reading, and a duplicate frame adds no new point.
      if (m.co_validity !== 'UNRELIABLE' && m.seq_class !== 'duplicate') n.coHistory = { ...s.coHistory, [m.node_id]: appendPoint(s.coHistory[m.node_id], m.rx_ts, m.co_ppm) };
      break;
    }
    case 'alert': {
      const { v, srv_seq, srv_ts, type, ...body } = m;
      const alerts = { ...s.alerts, [body.alert_id]: body };
      // Gone only when it has cleared AND someone acknowledged it: an unacknowledged cleared alert
      // stays for the card to show as "cleared" (P22).
      if (body.cleared_ts !== null && body.acknowledged_ts !== null) delete alerts[body.alert_id];
      n.alerts = alerts;
      break;
    }
    case 'episode': {
      const { v, srv_seq, srv_ts, type, ...body } = m;
      const episodes = { ...s.episodes, [body.episode_id]: body };
      if (body.state === 'RESOLVED') delete episodes[body.episode_id];
      n.episodes = episodes;
      break;
    }
    case 'link': {
      const old = s.nodes[m.node_id];
      if (old) n.nodes = { ...s.nodes, [m.node_id]: { ...old, link_state: m.state } };
      break;
    }
    case 'system': {
      n.recovering = m.recovering;
      n.rejectedFrames = m.rejected_frames;
      n.replay = m.replay ?? null;
      if (s.session) {
        // ADR 0085: a different session id means End shift ran (here or on another screen). The host opens the new session with monitoring off, so this page follows it without a reload.
        const next = m.session_id !== s.session.session_id;
        n.session = { ...s.session, session_id: m.session_id, mode: m.session_mode, ...(next ? { session_label: null } : {}) };
        if (next) n.monitoringActive = false;
      }
      n.banners = {
        base_offline: m.base === 'offline', logging_fault: m.logging_fault, host_gap: m.host_gap,
        host_power: m.host_power, audio_fault: m.audio_fault, abi_mismatch: m.abi_mismatch,
      };
      if (m.banner !== null && m.acknowledged_ts !== null) n.bannerAck = { ...s.bannerAck, [m.banner]: m.acknowledged_ts };
      break;
    }
    case 'advisory':
      n.advisories = { ...s.advisories, [m.node_id]: { node_id: m.node_id, risk: m.risk, reasons: m.reasons, action: m.action, quality: m.quality, source: m.source, srv_ts: m.srv_ts } };
      break;
    case 'ml':
      n.ml = { ...s.ml, [m.node_id]: { forecast_5min_ppm: m.forecast_5min_ppm, early_warning: m.early_warning, anomaly_unusual: m.anomaly_unusual, cohb_low: m.cohb_low, cohb_high: m.cohb_high, srv_ts: m.srv_ts } };
      break;
    default:
      break; // tick only moves lastSeq and lastSrvTs
  }
  return { state: n, resync: false };
}
