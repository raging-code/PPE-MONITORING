import { hotspotStates, type Limits, type Tone } from '../jacket/hotspots.ts';
import type { AlertBody, NodeSnap } from '../gen/ws.ts';
import { cn } from '../lib/utils.ts';

export interface GridProps { node: NodeSnap; alerts: AlertBody[]; limits: Limits }
const LOOK: Record<Tone, { icon: string; box: string; label: string }> = {
  neutral: { icon: '•', box: 'bg-surface-2 text-fg', label: 'text-dim' },
  grey: { icon: '?', box: 'bg-surface-2 text-dim', label: 'text-dim' },
  warning: { icon: '▲', box: 'bg-level-warning text-ink', label: 'text-ink' },
  danger: { icon: '✖', box: 'bg-level-danger text-white', label: 'text-white' },
};

// The shipped Tier 1 jacket view (3.1, 3.13): one tile per component with its value and state. Colour only for a real state, and every
// coloured tile also has an icon and a word, so it works in greyscale. Grey means the reading is unreliable.
// S7-12 (ADR 0082): three tiles to a row under the jacket (the name small on top, the value below), one short heading; the responder's name stays in the heading for screen readers only.
export default function ComponentGrid({ node, alerts, limits }: GridProps) {
  return (
    <section aria-label="Jacket components" data-testid="grid">
      <h2 className="mb-2 text-base font-bold text-dim"><span className="sr-only">{node.alias} components</span><span aria-hidden="true">Components</span></h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 md:grid-cols-3">
        {hotspotStates(node, alerts, limits).map((h) => (
          <li key={h.id} data-testid={`hs-${h.id}`} data-tone={h.tone} className={cn('rounded-xl border border-line px-3 py-2', LOOK[h.tone].box)}>
            <span className={cn('block text-sm font-semibold', LOOK[h.tone].label)}>{h.label}</span>
            <span className="block text-base font-bold"><span aria-hidden="true">{LOOK[h.tone].icon} </span>{h.word}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
