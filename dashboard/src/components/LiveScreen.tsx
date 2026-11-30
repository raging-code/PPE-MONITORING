import { memo, useEffect, useMemo, type ComponentType } from 'react';
import { CONSTANTS } from '../gen/constants.ts';
import { ackTargets, overlayAcks, pendingIds, pruneAcks } from '../alerts/ack.ts';
import { badgesFor, trayOrder } from '../alerts/rules.ts';
import { buildCards, isFlashing, type Card } from '../alerts/group.ts';
import { limitsOf } from '../alerts/readings.ts';
import { useLive } from '../store/live.ts';
import { useWd } from '../store/watchdog.ts'; // part 29.7: no banners or strip under the red NO LIVE DATA screen
import { dismissAlerts, minimizeCard, selectNode, useUi } from '../store/ui.ts';
import { acksStore, defaultActions, useAcks, type Actions } from '../store/actions.ts';
import AlertCard from './AlertCard.tsx';
import JacketView, { Boundary } from './JacketView.tsx';
import SystemBanners from './SystemBanners.tsx'; // part 29.7: the system problems now sit in the Alerts tab
import { useAlertSummary } from './AlertStrip.tsx'; // the Alerts tab and the strip at the top are gone: the alerts sit in a column beside the jacket card
import CoChart from './CoChart.tsx';
import Chips from './Chips.tsx';
import SidePanel from './SidePanel.tsx';
import EventLogBase from './EventLog.tsx';
import type { SaveDeps } from '../api/shift.ts';
import { limitsFrom } from '../alerts/trend.ts';
import CardActions from './CardActions.tsx';
import type { GridProps } from './ComponentGrid.tsx';
import NodeCard from './NodeCard.tsx'; // P22c-3: the never-heard card
import { useWearers } from '../store/wearers.ts'; // S8-2b: the alias of the firefighter on each jacket

const EventLog = memo(EventLogBase); // ui-smooth: a new reading does not redraw the log (it has its own data)

// Node cards, chips of minimized alerts and the tray. Part 29.7: two tabs under one page scroll. Dashboard holds the responders, the jacket with its readings and the event log.
// Alerts holds the system problems and the tray of alert cards (danger first). While Dashboard is open, a strip that sticks to the top of the window shows the worst open item
// and the Alerts tab carries a count, so nothing open is ever hidden behind a tab. Both tabs stay mounted (the inactive one is hidden by CSS), so the 3D jacket is not rebuilt.
// Nothing here scrolls on its own: the page is the only scroll area. The chips render in the top strip when the Shell asks for it (chipsInStrip); on their own, LiveScreen keeps them above the main area.
export default function LiveScreen({ actions = defaultActions, grid, chipsInStrip = false, fetchFn, saveDeps }: { actions?: Actions; grid?: ComponentType<GridProps>; chipsInStrip?: boolean; fetchFn?: typeof fetch; saveDeps?: SaveDeps }) {
  const alerts = useLive((s) => s.alerts), nodes = useLive((s) => s.nodes), roster = useLive((s) => s.roster), now = useLive((s) => s.lastSrvTs), episodes = useLive((s) => s.episodes), acks = useAcks((s) => s.acks), consts = useLive((s) => s.constants);
  const wearers = useWearers((s) => s.byNode), selected = useUi((s) => s.selected), minimized = useUi((s) => s.minimized), dismissed = useUi((s) => s.dismissed);
  const list = useMemo(() => overlayAcks(Object.values(alerts), acks), [alerts, acks]);
  const pending = useMemo(() => pendingIds(acks), [acks]);
  useEffect(() => { const next = pruneAcks(acksStore.getState().acks, alerts); if (next !== acksStore.getState().acks) acksStore.setState({ acks: next }); }, [alerts, acks]);
  const view = useMemo(() => buildCards(trayOrder(list, new Set(Object.keys(dismissed).map(Number)))), [list, dismissed]);
  const current = selected ?? roster[0]?.node_id ?? null;
  const coHistory = useLive((s) => s.coHistory), limits = useMemo(() => limitsFrom(consts), [consts]), rl = useMemo(() => limitsOf(consts), [consts]);
  const detail = useLive((s) => s.detail), advisories = useLive((s) => s.advisories), ml = useLive((s) => s.ml);
  const noData = useWd((s) => s.noData), sum = useAlertSummary();
  const flashing = new Set(view.cards.filter(isFlashing).map((c) => c.node_id));
  const online = roster.filter((r) => r.active && nodes[r.node_id] && nodes[r.node_id].last_rx_ts !== null); // a never-heard jacket has no row of its own: the jacket card says Not connected
  const isMin = (c: Card) => minimized[c.key] === c.sig;
  const visible = [...view.cards, ...view.slim].filter((c) => !isMin(c)).length; // an empty tray takes no space
  const show = (c: Card, dismissIds?: number[]) => (
    <AlertCard key={c.key} card={c} nodes={nodes} onSelect={selectNode} onMinimize={() => minimizeCard(c.key, c.sig)} onDismiss={dismissIds && (() => dismissAlerts(dismissIds))} pendingIds={pending}
      actions={c.kind === 'slim' ? undefined : <CardActions card={c} alias={nodes[c.node_id ?? -1]?.alias ?? 'Unknown node'} episodes={episodes} onAck={() => actions.acknowledge(ackTargets(c))} onResolve={actions.resolve} />} />
  );
  return (
    <div className="flex flex-1 flex-col" data-testid="live">
      {!chipsInStrip && <Chips />}
      <main className="flex-1 p-4 lg:p-6">
      <div className="mx-auto w-full max-w-[1680px] space-y-5">
      {roster.some((r) => r.active) ? (
        online.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {online.map((r) => <NodeCard key={r.node_id} node={nodes[r.node_id]} badges={badgesFor(list, r.node_id)} flashing={flashing.has(r.node_id)} selected={current === r.node_id} onSelect={selectNode} now={now} wearer={wearers[r.node_id] ?? null} />)}
          </div>
        )
      ) : <p className="text-xl font-semibold text-stale-text">No responders on the roster</p>}
      {/* The jacket card (3D model and Readings) on the left, the alerts in a column on its right. Under xl the column drops below the card. */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div data-testid="panel-jacket" className="min-w-0 space-y-5">
          {current !== null && nodes[current] && (
            <JacketView grid={grid} node={nodes[current]} alerts={list}
              limits={{ bat_warn_pct: Number(consts.bat_warn_pct ?? CONSTANTS.bat_warn_pct), co_clamp_max_ppm: Number(consts.co_clamp_max_ppm ?? CONSTANTS.co_clamp_max_ppm) }}>
              {/* Part 29.6: the readings sit inside the jacket card, under the 3D stage, instead of in a column beside it. */}
              <Boundary key={current} text="Readings unavailable">
                <SidePanel embedded node={nodes[current]} now={now} detail={detail[current]} ml={ml?.[current]} advisory={advisories[current]} k={rl}>
                  <Boundary key={current} text="Chart unavailable">
                    <CoChart alias={nodes[current].alias} history={coHistory[current]} now={now ?? 0} limits={limits} unreliable={nodes[current].co_validity === 'UNRELIABLE'} />
                  </Boundary>
                </SidePanel>
              </Boundary>
            </JacketView>
          )}
        </div>
        <aside aria-label="Alerts and system problems" data-testid="panel-alerts" className="min-w-0 space-y-4">
          <h2 className="m-0 text-xl font-bold text-fg">Alerts</h2>
          {!noData && sum.banners > 0 && (
            <section aria-label="System problems" className="space-y-2">
              <h2 className="m-0 text-base font-bold text-muted">System problems</h2>
              <div className="overflow-hidden rounded-2xl border border-line"><SystemBanners /></div>
            </section>
          )}
          {visible > 0 && <h2 className="m-0 text-base font-bold text-muted">Open alerts</h2>}
          <section aria-label="Alerts" data-testid="tray" className="space-y-4">
            <div className="grid gap-4">{view.cards.filter((c) => !isMin(c)).map((c) => show(c))}</div>
            <div className="grid gap-2">{view.slim.filter((c) => !isMin(c)).map((c) => show(c, c.lines.flatMap((l) => l.ids)))}</div>
          </section>
          {sum.count === 0 && visible === 0 && <p data-testid="alerts-clear" className="m-0 rounded-2xl border border-line bg-surface p-5 text-center text-lg font-semibold"><span aria-hidden="true">✓ </span>No open alerts or system problems</p>}
        </aside>
      </div>
      <div className="defer"><Boundary text="Event log unavailable"><EventLog fetchFn={fetchFn} saveDeps={saveDeps} /></Boundary></div>
      </div>
      </main>
    </div>
  );
}
