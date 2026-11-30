// Part 1: which open items pop up (pure: no DOM, no store).
// An item pops up when it is open, nobody acknowledged it and it has not been closed. An alert card is closed by minimizing it
// (the signature changes with a new raise or a higher level, so it pops up again); a system problem is closed by remembering its text.
import type { NodeSnap } from '../gen/ws.ts';
import type { BannerView } from './banners.ts';
import { LEVEL_RANK, type Level } from './catalog.ts';
import { lineText, type Card } from './group.ts';
import { levelView } from './style.ts';

export interface PopupItem { id: string; source: 'card' | 'banner'; key: string; sig: string; level: Level; icon: string; heading: string; text: string; extra: number }
export const MAX_POPUP = 4; // items drawn at once; "Close all" still closes the rest

const wordOf = (c: Card): string => (c.kind === 'unauth' ? 'UNVERIFIED' : c.kind === 'slim' ? 'ESTIMATE' : levelView(c.level).word);
const waiting = (c: Card) => c.lines.filter((l) => !l.cleared && l.alert.acknowledged_ts === null);

export function popupItems(cards: Card[], slim: Card[], banners: BannerView[], minimized: Record<string, string>, bannerSeen: Record<string, string>, nodes: Record<number, NodeSnap>, closed: Record<string, string> = {}): PopupItem[] {
  const out: PopupItem[] = [];
  for (const c of [...cards, ...slim]) {
    const open = waiting(c);
    if (open.length === 0 || minimized[c.key] === c.sig || closed[c.key] === c.sig) continue;
    out.push({ id: 'card:' + c.key, source: 'card', key: c.key, sig: c.sig, level: c.level, icon: levelView(c.level).icon, heading: wordOf(c), text: lineText(open[0].alert, c.node_id === null ? undefined : nodes[c.node_id]), extra: open.length - 1 });
  }
  for (const b of banners) {
    if (b.acked || bannerSeen[b.kind] === b.text) continue;
    out.push({ id: 'banner:' + b.kind, source: 'banner', key: b.kind, sig: b.text, level: b.level, icon: levelView(b.level).icon, heading: levelView(b.level).word, text: b.text, extra: 0 });
  }
  return out.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]); // stable: danger first, then the order above
}
