// Part 29.7: what the Alerts tab badge and the strip on the Dashboard tab say. Pure: no DOM, no store.
// The strip shows the worst open item (an alert card or a system problem) when it is a warning or a danger; the count is every open item.
import type { NodeSnap } from '../gen/ws.ts';
import type { BannerView } from './banners.ts';
import { LEVEL_RANK, type Level } from './catalog.ts';
import { lineText, type Card } from './group.ts';
import { levelView } from './style.ts';

export interface StripLine { level: Level; icon: string; text: string }
export interface AlertSummary { count: number; banners: number; level: Level; top: StripLine | null; more: number }

const isOpen = (c: Card): boolean => c.lines.some((l) => !l.cleared); // a card whose alerts have all cleared is history, not an open item
const wordOf = (c: Card): string => (c.kind === 'unauth' ? 'UNVERIFIED' : c.kind === 'slim' ? 'ESTIMATE' : levelView(c.level).word);

export function summarize(cards: Card[], slim: Card[], banners: BannerView[], nodes: Record<number, NodeSnap>): AlertSummary {
  const items: StripLine[] = [];
  for (const c of [...cards, ...slim].filter(isOpen)) {
    const l = c.lines.find((x) => !x.cleared) ?? c.lines[0];
    items.push({ level: c.level, icon: levelView(c.level).icon, text: `${wordOf(c)}: ${lineText(l.alert, c.node_id === null ? undefined : nodes[c.node_id])}` });
  }
  for (const b of banners) items.push({ level: b.level, icon: levelView(b.level).icon, text: b.text });
  items.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]); // stable: alert cards stay ahead of system problems of the same level
  const head = items[0];
  return { count: items.length, banners: banners.length, level: head?.level ?? 'NONE', top: head && LEVEL_RANK[head.level] >= LEVEL_RANK.WARNING ? head : null, more: Math.max(0, items.length - 1) };
}
