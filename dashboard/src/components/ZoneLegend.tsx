import { cn } from '../lib/utils.ts';
import { ZONE_LOOK, type ZoneId, type ZoneState } from '../jacket/zones.ts';
import type { Tone } from '../jacket/hotspots.ts';

// Part 29.5: the jacket shows its boxes as dots, and the details open only when a box is pressed (on the coat or here). Two pieces:
// ZoneInfo is the card that opens for the pressed box (every part in it, each with an icon and a word, so colour is never alone);
// ZoneLegend is the same four boxes as plain buttons for keyboard and screen-reader users. It is hidden until it gets the keyboard focus.
const BOX: Record<Tone, string> = {
  neutral: 'border-line bg-surface-2 text-fg',
  grey: 'border-line bg-surface-2 text-dim',
  warning: 'border-transparent bg-level-warning text-ink',
  danger: 'border-transparent bg-level-danger text-white',
};
export interface LegendProps { zones: ZoneState[]; focus: ZoneId | null; onFocus: (id: ZoneId | null) => void; alias: string }

export function ZoneInfo({ zone, onClose }: { zone: ZoneState; onClose: () => void }) {
  return (
    <section aria-label={`${zone.label} details`} data-testid="zone-info" data-tone={zone.tone} className="rounded-2xl border border-line bg-canvas/90 p-3 shadow-lg backdrop-blur xl:w-80">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="m-0 text-lg font-bold">{zone.label}</h2>
          <p className={cn('m-0 mt-1 inline-block rounded-lg border px-2 py-0.5 text-base font-bold', BOX[zone.tone])}><span aria-hidden="true">{zone.icon} </span>{zone.word}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="min-h-11 min-w-11 shrink-0 rounded-lg border border-line bg-surface-2 text-base font-semibold text-fg"><span aria-hidden="true">✕</span></button>
      </div>
      <ul className="m-0 mt-2 grid list-none gap-1 p-0">
        {zone.parts.map((p) => (
          <li key={p.id} data-testid={`part-${p.id}`} data-tone={p.tone} className={cn('flex items-baseline justify-between gap-3 rounded-lg border px-2.5 py-1.5 text-base', BOX[p.tone])}>
            <span className="font-semibold">{p.label}</span>
            <span className="text-right font-bold"><span aria-hidden="true">{ZONE_LOOK[p.tone].icon} </span>{p.word}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ZoneLegend({ zones, focus, onFocus, alias }: LegendProps) {
  return (
    <section aria-label="Jacket status" data-testid="zones" className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:bottom-3 focus-within:left-4 focus-within:z-10 focus-within:w-64 focus-within:rounded-2xl focus-within:border focus-within:border-line focus-within:bg-canvas/90 focus-within:p-2">
      <h2 className="m-0 px-2 pb-1 text-sm font-semibold text-dim"><span className="sr-only">{alias} </span>Jacket status</h2>
      <ul className="m-0 grid list-none gap-1 p-0">
        {zones.map((z) => (
          <li key={z.id} data-testid={`zone-${z.id}`} data-tone={z.tone}>
            <button type="button" aria-pressed={focus === z.id} onClick={() => onFocus(focus === z.id ? null : z.id)}
              className={cn('block min-h-11 w-full rounded-xl border px-3 py-1.5 text-left text-sm', BOX[z.tone])}>
              <span className="flex items-center justify-between gap-2"><span className="font-semibold">{z.label}</span><span className="font-bold"><span aria-hidden="true">{z.icon} </span>{z.word}</span></span>
              <span className="mt-0.5 block leading-snug opacity-80">{z.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
