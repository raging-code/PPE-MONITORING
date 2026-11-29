import { useMemo, type KeyboardEvent } from 'react';
import { overlayAcks } from '../alerts/ack.ts';
import { bannersFor } from '../alerts/banners.ts';
import type { Level } from '../alerts/catalog.ts';
import { buildCards } from '../alerts/group.ts';
import { trayOrder } from '../alerts/rules.ts';
import { summarize, type AlertSummary } from '../alerts/summary.ts';
import { cn } from '../lib/utils.ts';
import { useLive } from '../store/live.ts';
import { setTab, useUi, type Tab } from '../store/ui.ts';
import { useAcks } from '../store/actions.ts';

// Part 29.7: the Dashboard and Alerts tabs, and the strip that keeps the worst open item in sight while the Dashboard tab is open.
// The count and the strip read the same open items the Alerts tab lists (alert cards and system problems), so nothing can be open and not counted.
export function useAlertSummary(): AlertSummary {
  const alerts = useLive((s) => s.alerts), nodes = useLive((s) => s.nodes), acks = useAcks((s) => s.acks), dismissed = useUi((s) => s.dismissed);
  const recovering = useLive((s) => s.recovering), banners = useLive((s) => s.banners), bannerAck = useLive((s) => s.bannerAck);
  return useMemo(() => {
    const v = buildCards(trayOrder(overlayAcks(Object.values(alerts), acks), new Set(Object.keys(dismissed).map(Number))));
    return summarize(v.cards, v.slim, bannersFor({ recovering, banners, bannerAck }), nodes);
  }, [alerts, nodes, acks, dismissed, recovering, banners, bannerAck]);
}

const LOOK: Record<Level, string> = { DANGER: 'bg-level-danger text-white', WARNING: 'bg-level-warning text-ink', NONE: 'bg-surface-3 text-fg' };

// Sticks to the top of the window while the page scrolls. Pressing it opens the Alerts tab. The icon and the word come with the colour (3.6).
// The wrapper is a live region that is always there, so a new danger is read out; it has no role, so it adds no alert or status of its own.
export function AlertStrip() {
  const s = useAlertSummary(), t = s.top;
  return (
    <div aria-live="assertive" aria-atomic="true" data-testid="alert-strip-region" className="sticky top-0 z-30 empty:hidden">
      {t && (
        <button type="button" data-testid="alert-strip" data-level={t.level} onClick={() => setTab('alerts')}
          className={cn('flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-1.5 text-left text-lg font-bold shadow-lg shadow-black/40', LOOK[t.level])}>
          <span aria-hidden="true">{t.icon}</span><span>{t.text}</span>
          {s.more > 0 && <span className="text-base font-semibold">+{s.more} more</span>}
          <span className="ml-auto text-base font-semibold underline">View alerts</span>
        </button>
      )}
    </div>
  );
}

const TABS: { id: Tab; label: string }[] = [{ id: 'dashboard', label: 'Dashboard' }, { id: 'alerts', label: 'Alerts' }];

export function TabBar({ count, level }: { count: number; level: Level }) {
  const tab = useUi((s) => s.tab);
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].id;
    setTab(next); document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Screen" className="inline-flex gap-1 rounded-2xl border border-line bg-surface p-1">
      {TABS.map((t) => (
        <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)} onKeyDown={move}
          className={cn('inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-base font-semibold', tab === t.id ? 'bg-accent text-canvas' : 'text-fg hover:bg-surface-2')}>
          {t.label}
          {t.id === 'alerts' && count > 0 && (
            <span data-testid="alerts-count" className={cn('rounded-full px-2 text-sm font-bold', LOOK[level])}>{count}<span className="sr-only"> open</span></span>
          )}
        </button>
      ))}
    </div>
  );
}
