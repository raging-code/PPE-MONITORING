import { useMemo } from 'react';
import { overlayAcks } from '../alerts/ack.ts';
import { bannersFor } from '../alerts/banners.ts';
import { buildCards } from '../alerts/group.ts';
import { MAX_POPUP, popupItems, type PopupItem } from '../alerts/popup.ts';
import { trayOrder } from '../alerts/rules.ts';
import { levelView } from '../alerts/style.ts';
import { cn } from '../lib/utils.ts';
import { useLive } from '../store/live.ts';
import { useWd } from '../store/watchdog.ts';
import { closePopup, seeBanner, useUi } from '../store/ui.ts';
import { useAcks } from '../store/actions.ts';

// New alerts pop up in the middle of the screen over a dimmed, blurred page, one row per alert (z-40: under the SIM button at z-[60]; Settings, Sessions and the red NO LIVE DATA screen are z-50).
// Close only closes the pop-up row: the alert card stays in the Alerts tab (it is not minimized), and a system problem stays listed in the Alerts column.
// A new raise or a higher level of the same alert opens its pop-up again.
// z-40: under Settings, Sessions and the red NO LIVE DATA screen (z-50).
const BTN = 'min-h-11 shrink-0 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3';

export default function AlertPopup() {
  const alerts = useLive((s) => s.alerts), nodes = useLive((s) => s.nodes), acks = useAcks((s) => s.acks), recovering = useLive((s) => s.recovering), banners = useLive((s) => s.banners), bannerAck = useLive((s) => s.bannerAck);
  const dismissed = useUi((s) => s.dismissed), minimized = useUi((s) => s.minimized), bannerSeen = useUi((s) => s.bannerSeen), popupClosed = useUi((s) => s.popupClosed), noData = useWd((s) => s.noData);
  const items = useMemo(() => {
    const v = buildCards(trayOrder(overlayAcks(Object.values(alerts), acks), new Set(Object.keys(dismissed).map(Number))));
    return popupItems(v.cards, v.slim, bannersFor({ recovering, banners, bannerAck }), minimized, bannerSeen, nodes, popupClosed);
  }, [alerts, acks, dismissed, minimized, bannerSeen, popupClosed, recovering, banners, bannerAck, nodes]);
  if (noData || items.length === 0) return null;
  const close = (i: PopupItem) => (i.source === 'card' ? closePopup(i.key, i.sig) : seeBanner(i.key, i.sig));
  const shown = items.slice(0, MAX_POPUP), hidden = items.length - shown.length;
  return (
    <div data-testid="alert-popup-backdrop" className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/50 p-4 backdrop-blur-md">
    <section aria-label="New alerts" aria-live="assertive" data-testid="alert-popup" className="pop relative max-h-[calc(100dvh-2rem)] w-[min(32rem,100%)] space-y-3 overflow-y-auto rounded-3xl border border-line bg-surface p-4 text-fg shadow-2xl shadow-black/50">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-bold">New alerts ({items.length})</h2>
        {items.length > 1 && <button type="button" data-testid="popup-close-all" className={BTN} onClick={() => items.forEach(close)}>Close all</button>}
      </div>
      <ul className="m-0 list-none space-y-2 p-0">
        {shown.map((i) => (
          <li key={i.id} data-testid={'popup-' + i.id} data-level={i.level} className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="m-0"><span className={cn('rounded-lg px-2 py-0.5 text-sm font-bold', i.source === 'card' && i.level === 'NONE' ? 'bg-surface-3 text-fg' : levelView(i.level).box)}><span aria-hidden="true">{i.icon} </span>{i.heading}</span></p>
              <p className="m-0 text-base font-semibold">{i.text}{i.extra > 0 && <span className="ml-2 text-sm font-normal text-muted">+{i.extra} more</span>}</p>
            </div>
            <button type="button" className={BTN} aria-label={'Close alert: ' + i.heading} onClick={() => close(i)}>Close</button>
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="m-0 text-sm text-muted">+{hidden} more. Close one to see the next.</p>}
    </section>
    </div>
  );
}
