// A rostered node never heard (3.7): a grey card with no level and no colour of a level. Before Start monitoring it also says NOT READY.
// S7-12 (ADR 0082): one slim row, like the other responder cards.
export default function NotConnectedCard({ alias, notReady, wearer = null }: { alias: string; notReady: boolean; wearer?: string | null }) {
  return (
    <div data-testid={`node-${alias}-none`} className="min-h-11 rounded-2xl border-2 border-dashed border-dim bg-surface/60 px-5 py-3 text-dim">
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2 text-lg font-bold"><span aria-hidden="true">•</span><span>{alias}</span><span>Not connected</span></span>
        {wearer && <span className="text-base">Worn by {wearer}</span>}
        {notReady && <span className="text-base font-semibold">NOT READY</span>}
      </span>
    </div>
  );
}
