import { cn } from '../lib/utils.ts';
import { ZONE_LOOK, type ZoneId, type ZoneState } from '../jacket/zones.ts';
import type { Tone } from '../jacket/hotspots.ts';

// The words next to the 3D jacket (part 29.4): one row per marked place, with the same colour as its marker plus an icon and a word, so the state
// is readable in greyscale and by a screen reader. A row and its marker answer each other: press a row and the marker on the coat grows, and the other way round.
const BOX: Record<Tone, string> = {
  neutral: 'border-line bg-surface-2 text-fg',
  grey: 'border-line bg-surface-2 text-dim',
  warning: 'border-transparent bg-level-warning text-ink',
  danger: 'border-transparent bg-level-danger text-white',
};
export interface LegendProps { zones: ZoneState[]; focus: ZoneId | null; onFocus: (id: ZoneId | null) => void; alias: string }

export default function ZoneLegend({ zones, focus, onFocus, alias }: LegendProps) {
  return (
    <section aria-label="Jacket status" data-testid="zones" className="rounded-2xl border border-line bg-canvas/80 p-2 backdrop-blur xl:w-64">
      <h2 className="m-0 px-2 pb-1 pt-0.5 text-sm font-semibold text-dim"><span className="sr-only">{alias} </span>Jacket status</h2>
      <ul className="m-0 grid list-none gap-1 p-0 sm:grid-cols-2 xl:grid-cols-1">
        {zones.map((z) => (
          <li key={z.id} data-testid={`zone-${z.id}`} data-tone={z.tone}>
            <button type="button" aria-pressed={focus === z.id} onClick={() => onFocus(focus === z.id ? null : z.id)}
              className={cn('block min-h-11 w-full rounded-xl border px-3 py-1.5 text-left', BOX[z.tone], focus === z.id && 'ring-2 ring-accent')}>
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-black/30" style={{ background: ZONE_LOOK[z.tone].color }} />{z.label}
                </span>
                <span className="text-sm font-bold"><span aria-hidden="true">{z.icon} </span>{z.word}</span>
              </span>
              <span className="mt-0.5 block text-sm leading-snug opacity-80">{z.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
