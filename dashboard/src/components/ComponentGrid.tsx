import { hotspotStates, type Limits, type Tone } from '../jacket/hotspots.ts';
import type { AlertBody, NodeSnap } from '../gen/ws.ts';
import { cn } from '../lib/utils.ts';

export interface GridProps { node: NodeSnap; alerts: AlertBody[]; limits: Limits }
const LOOK: Record<Tone, { icon: string; box: string }> = {
  neutral: { icon: '•', box: 'bg-surface-2 text-fg' },
  grey: { icon: '?', box: 'bg-surface-2 text-dim' },
  warning: { icon: '▲', box: 'bg-level-warning text-ink' },
  danger: { icon: '✖', box: 'bg-level-danger text-white' },
};

// The shipped Tier 1 jacket view (3.1, 3.13): one row per component with its value and state. Colour only for a real state, and every
// coloured row also has an icon and a word, so it works in greyscale. Grey means the reading is unreliable.
// S7-11 (ADR 0081): no card of its own; the jacket panel puts it beside the 3D jacket. One compact row per component: the name on the left, the icon and word on the right.
export default function ComponentGrid({ node, alerts, limits }: GridProps) {
  return (
    <section aria-label="Jacket components" data-testid="grid">
      <h2 className="mb-3 text-lg font-bold">{node.alias} components</h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 xl:grid-cols-1">
        {hotspotStates(node, alerts, limits).map((h) => (
          <li key={h.id} data-testid={`hs-${h.id}`} data-tone={h.tone} className={cn('flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2', LOOK[h.tone].box)}>
            <span className="text-sm font-semibold">{h.label}</span>
            <span className="text-base font-bold"><span aria-hidden="true">{LOOK[h.tone].icon} </span>{h.word}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
