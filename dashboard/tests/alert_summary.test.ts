// Requirements: REQ-UI-001, REQ-UI-008
// Part 29.7: what the strip and the Alerts tab count. Pure logic.
import { describe, it, expect } from 'vitest';
import { summarize } from '../src/alerts/summary.ts';
import type { Card } from '../src/alerts/group.ts';
import type { BannerView } from '../src/alerts/banners.ts';

const alert = (id: number, type: string, level: string, nodeId: number | null) => ({ alert_id: id, node_id: nodeId, alert_type: type, level, reasons: null, authenticated: 1, episode_id: null,
  raised_ts: 1000 + id, cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: null, last_seen_ts: null });
const card = (key: string, level: 'NONE' | 'WARNING' | 'DANGER', nodeId: number, cleared = false, kind: Card['kind'] = 'responder'): Card => ({ key, kind, node_id: nodeId, level,
  lines: [{ alert: alert(nodeId, 'man_down', level, nodeId) as never, ids: [nodeId], count: 1, cleared }], raised_ts: 1000, sig: `${nodeId}:${level}` });
const ban = (kind: BannerView['kind'], level: BannerView['level']): BannerView => ({ kind, text: `${kind} text`, level, ackable: false, acked: false });

describe('summarize', () => {
  it('has no strip and a zero count when nothing is open', () => {
    expect(summarize([], [], [], {})).toEqual({ count: 0, banners: 0, level: 'NONE', top: null, more: 0 });
  });
  it('puts the worst item on the strip, danger before warning, and counts the rest', () => {
    const s = summarize([card('n1', 'WARNING', 1), card('n2', 'DANGER', 2)], [], [ban('audio_fault', 'WARNING')], {});
    expect(s.level).toBe('DANGER'); expect(s.top?.icon).toBe('✖'); expect(s.top?.text.startsWith('DANGER: ')).toBe(true); expect(s.count).toBe(3); expect(s.more).toBe(2); expect(s.banners).toBe(1);
  });
  it('a system problem can be the worst item, and an information notice is counted without a strip', () => {
    expect(summarize([card('n1', 'WARNING', 1)], [], [ban('base_offline', 'DANGER')], {}).top?.text).toBe('base_offline text');
    const info = summarize([], [], [ban('host_gap', 'NONE')], {}); expect(info.top).toBeNull(); expect(info.count).toBe(1); expect(info.level).toBe('NONE');
  });
  it('leaves out a card whose alerts have all cleared, and names estimates and unverified alerts as such', () => {
    expect(summarize([card('n1', 'DANGER', 1, true)], [], [], {}).count).toBe(0);
    expect(summarize([card('u3', 'WARNING', 3, false, 'unauth')], [], [], {}).top?.text.startsWith('UNVERIFIED: ')).toBe(true);
    expect(summarize([], [card('e4', 'NONE', 4, false, 'slim')], [], {}).top).toBeNull();
  });
});
