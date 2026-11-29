// patch-alerts-column.mjs
// Changes the live screen so that:
//  1. The row "FF-01 Not connected  Worn by FFR-01  NOT READY" under the tabs is gone. The jacket card header already says who wears the jacket and "Not connected · Not ready".
//  2. The red strip at the top ("BASE OFFLINE ... +1 more") and the Dashboard/Alerts tabs are gone. System problems and alert cards now sit in an "Alerts" column on the
//     right of the jacket card (3D model + Readings). Under the xl breakpoint (1280 px) the column drops below the card. With nothing open it shows "No open alerts or system problems".
//  3. Bigger, brighter text on the jacket card (header, CO number, Readings, CO chart, zone box), the sound bar, the top strip and the mode bar.
//     New colour token --color-muted (#aeb6c6) is used instead of the dim grey for the small labels there.
//  4. Tests are updated to match: alerts_tab, layout_ui, banners_ui.
//
// Run AFTER patch-jacket-panel-premium / -obsidian / -layout (they are already in the code you sent).
// Usage: drop this file in the repo root (PPE-MONITORING-main/) and run:   node patch-alerts-column.mjs     (--check = report only, writes nothing)
// Safe to run twice. Nothing is written unless every edit matches. CRLF kept. Backups: <file>.bak-alertscol
// NotConnectedCard.tsx and AlertStrip.tsx's AlertStrip/TabBar stay in the repo, unused by the live screen (settings_ui.test still renders NotConnectedCard).
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const BASES = ['dashboard', '.'];
const base = BASES.find((b) => fs.existsSync(path.join(b, 'src', 'components', 'JacketPanel.tsx')));
if (!base) { console.error('✖ Cannot find dashboard/src/components/JacketPanel.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const jp = fs.readFileSync(path.join(base, 'src', 'components', 'JacketPanel.tsx'), 'utf8');
if (!jp.includes('jacket-header')) { console.error('✖ Run patch-jacket-panel-premium.mjs, -obsidian.mjs and -layout.mjs first, then this one.'); process.exit(1); }

const EDITS = {
 "src/components/LiveScreen.tsx": [
  {
   "find": "import { cn } from '../lib/utils.ts';\n",
   "replace": ""
  },
  {
   "find": "import { AlertStrip, TabBar, useAlertSummary } from './AlertStrip.tsx';",
   "replace": "import { useAlertSummary } from './AlertStrip.tsx'; // the Alerts tab and the strip at the top are gone: the alerts sit in a column beside the jacket card"
  },
  {
   "find": "import NotConnectedCard from './NotConnectedCard.tsx';\n",
   "replace": ""
  },
  {
   "find": "useWearers((s) => s.byNode), monitoring = useLive((s) => s.monitoringActive), selected",
   "replace": "useWearers((s) => s.byNode), selected"
  },
  {
   "find": "const noData = useWd((s) => s.noData), tab = useUi((s) => s.tab), sum = useAlertSummary();",
   "replace": "const noData = useWd((s) => s.noData), sum = useAlertSummary();"
  },
  {
   "find": "  const isMin = (c: Card) =>",
   "replace": "  const online = roster.filter((r) => r.active && nodes[r.node_id] && nodes[r.node_id].last_rx_ts !== null); // a never-heard jacket has no row of its own: the jacket card says Not connected\n  const isMin = (c: Card) =>"
  },
  {
   "find": "      {!noData && <AlertStrip />}\n",
   "replace": ""
  },
  {
   "find": "      <TabBar count={sum.count} level={sum.level} />\n      <div role=\"tabpanel\" id=\"panel-dashboard\" aria-labelledby=\"tab-dashboard\" data-testid=\"panel-dashboard\" className={cn('space-y-5', tab !== 'dashboard' && 'hidden')}>\n      {roster.some((r) => r.active) ? (\n        <div className=\"grid gap-3 sm:grid-cols-2 xl:grid-cols-3\">\n          {roster.filter((r) => r.active).map((r) => nodes[r.node_id] && nodes[r.node_id].last_rx_ts !== null\n            ? <NodeCard key={r.node_id} node={nodes[r.node_id]} badges={badgesFor(list, r.node_id)} flashing={flashing.has(r.node_id)} selected={current === r.node_id} onSelect={selectNode} now={now} wearer={wearers[r.node_id] ?? null} />\n            : <NotConnectedCard key={r.node_id} alias={r.alias} notReady={!monitoring} wearer={wearers[r.node_id] ?? null} />)}\n        </div>\n      ) : <p className=\"text-xl font-semibold text-stale-text\">No responders on the roster</p>}\n      {current !== null && nodes[current] && (\n        <JacketView grid={grid} node={nodes[current]} alerts={list}\n          limits={{ bat_warn_pct: Number(consts.bat_warn_pct ?? CONSTANTS.bat_warn_pct), co_clamp_max_ppm: Number(consts.co_clamp_max_ppm ?? CONSTANTS.co_clamp_max_ppm) }}>\n          {/* Part 29.6: the readings sit inside the jacket card, under the 3D stage, instead of in a column beside it. */}\n          <Boundary key={current} text=\"Readings unavailable\">\n            <SidePanel embedded node={nodes[current]} now={now} detail={detail[current]} advisory={advisories[current]} k={rl}>\n              <Boundary key={current} text=\"Chart unavailable\">\n                <CoChart alias={nodes[current].alias} history={coHistory[current]} now={now ?? 0} limits={limits} unreliable={nodes[current].co_validity === 'UNRELIABLE'} />\n              </Boundary>\n            </SidePanel>\n          </Boundary>\n        </JacketView>\n      )}\n",
   "replace": "      {roster.some((r) => r.active) ? (\n        online.length > 0 && (\n          <div className=\"grid gap-3 sm:grid-cols-2 xl:grid-cols-3\">\n            {online.map((r) => <NodeCard key={r.node_id} node={nodes[r.node_id]} badges={badgesFor(list, r.node_id)} flashing={flashing.has(r.node_id)} selected={current === r.node_id} onSelect={selectNode} now={now} wearer={wearers[r.node_id] ?? null} />)}\n          </div>\n        )\n      ) : <p className=\"text-xl font-semibold text-stale-text\">No responders on the roster</p>}\n      {/* The jacket card (3D model and Readings) on the left, the alerts in a column on its right. Under xl the column drops below the card. */}\n      <div className=\"grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]\">\n        <div data-testid=\"panel-jacket\" className=\"min-w-0 space-y-5\">\n          {current !== null && nodes[current] && (\n            <JacketView grid={grid} node={nodes[current]} alerts={list}\n              limits={{ bat_warn_pct: Number(consts.bat_warn_pct ?? CONSTANTS.bat_warn_pct), co_clamp_max_ppm: Number(consts.co_clamp_max_ppm ?? CONSTANTS.co_clamp_max_ppm) }}>\n              {/* Part 29.6: the readings sit inside the jacket card, under the 3D stage, instead of in a column beside it. */}\n              <Boundary key={current} text=\"Readings unavailable\">\n                <SidePanel embedded node={nodes[current]} now={now} detail={detail[current]} advisory={advisories[current]} k={rl}>\n                  <Boundary key={current} text=\"Chart unavailable\">\n                    <CoChart alias={nodes[current].alias} history={coHistory[current]} now={now ?? 0} limits={limits} unreliable={nodes[current].co_validity === 'UNRELIABLE'} />\n                  </Boundary>\n                </SidePanel>\n              </Boundary>\n            </JacketView>\n          )}\n        </div>\n        <aside aria-label=\"Alerts and system problems\" data-testid=\"panel-alerts\" className=\"min-w-0 space-y-4\">\n          <h2 className=\"m-0 text-xl font-bold text-fg\">Alerts</h2>\n          {!noData && sum.banners > 0 && (\n            <section aria-label=\"System problems\" className=\"space-y-2\">\n              <h2 className=\"m-0 text-base font-bold text-muted\">System problems</h2>\n              <div className=\"overflow-hidden rounded-2xl border border-line\"><SystemBanners /></div>\n            </section>\n          )}\n          {visible > 0 && <h2 className=\"m-0 text-base font-bold text-muted\">Open alerts</h2>}\n          <section aria-label=\"Alerts\" data-testid=\"tray\" className=\"space-y-4\">\n            <div className=\"grid gap-4\">{view.cards.filter((c) => !isMin(c)).map((c) => show(c))}</div>\n            <div className=\"grid gap-2\">{view.slim.filter((c) => !isMin(c)).map((c) => show(c, c.lines.flatMap((l) => l.ids)))}</div>\n          </section>\n          {sum.count === 0 && visible === 0 && <p data-testid=\"alerts-clear\" className=\"m-0 rounded-2xl border border-line bg-surface p-5 text-center text-lg font-semibold\"><span aria-hidden=\"true\">✓ </span>No open alerts or system problems</p>}\n        </aside>\n      </div>\n"
  },
  {
   "find": "      </div>\n      <div role=\"tabpanel\" id=\"panel-alerts\" aria-labelledby=\"tab-alerts\" data-testid=\"panel-alerts\" className={cn('space-y-5', tab !== 'alerts' && 'hidden')}>\n        {!noData && sum.banners > 0 && (\n          <section aria-label=\"System problems\" className=\"space-y-2\">\n            <h2 className=\"m-0 text-base font-bold text-dim\">System problems</h2>\n            <div className=\"overflow-hidden rounded-2xl border border-line\"><SystemBanners /></div>\n          </section>\n        )}\n        {visible > 0 && <h2 className=\"m-0 text-base font-bold text-dim\">Open alerts</h2>}\n        <section aria-label=\"Alerts\" data-testid=\"tray\" className=\"space-y-4\">\n          <div className=\"grid gap-4 md:grid-cols-2 xl:grid-cols-3\">{view.cards.filter((c) => !isMin(c)).map((c) => show(c))}</div>\n          <div className=\"grid gap-2\">{view.slim.filter((c) => !isMin(c)).map((c) => show(c, c.lines.flatMap((l) => l.ids)))}</div>\n        </section>\n        {sum.count === 0 && visible === 0 && <p data-testid=\"alerts-clear\" className=\"m-0 rounded-2xl border border-line bg-surface p-6 text-center text-lg font-semibold\"><span aria-hidden=\"true\">✓ </span>No open alerts or system problems</p>}\n      </div>\n",
   "replace": ""
  }
 ],
 "src/index.css": [
  {
   "find": "  --color-dim: #82899a;\n",
   "replace": "  --color-dim: #82899a;\n  --color-muted: #aeb6c6; /* brighter grey for the small labels of the jacket card and the bars: easy to read from a metre away */\n"
  }
 ],
 "src/components/JacketPanel.tsx": [
  {
   "find": "<p className=\"m-0 text-base font-bold tracking-tight text-fg\">{node.alias}</p>{wearer && <p className=\"m-0 mt-0.5 text-sm text-dim\">Worn by {wearer}</p>}",
   "replace": "<p className=\"m-0 text-2xl font-bold tracking-tight text-fg\">{node.alias}</p>{wearer && <p className=\"m-0 mt-1 text-lg text-muted\">Worn by {wearer}</p>}"
  },
  {
   "find": "<p className=\"m-0 text-sm font-semibold text-dim\">{status}</p>",
   "replace": "<p className=\"m-0 text-lg font-semibold text-muted\">{status}</p>"
  },
  {
   "find": "xl:w-[16rem] xl:items-end xl:text-right",
   "replace": "xl:w-[19rem] xl:items-end xl:text-right"
  },
  {
   "find": "<p className=\"m-0 text-sm font-semibold text-dim\">Carbon monoxide</p>",
   "replace": "<p className=\"m-0 text-lg font-semibold text-muted\">Carbon monoxide</p>"
  },
  {
   "find": "text-[68px] font-extrabold",
   "replace": "text-[88px] font-extrabold"
  },
  {
   "find": "ml-1 text-[17px] font-semibold tracking-normal text-dim",
   "replace": "ml-1.5 text-[24px] font-semibold tracking-normal text-muted"
  },
  {
   "find": "px-3.5 py-1.5 text-sm font-semibold text-dim",
   "replace": "px-4 py-1.5 text-lg font-semibold text-fg/90"
  },
  {
   "find": "<p className=\"m-0 mt-3 text-sm text-dim\">Warning <b className=\"font-semibold text-fg/80\">{lim.warn}</b> · Danger <b className=\"font-semibold text-fg/80\">{lim.danger}</b></p>",
   "replace": "<p className=\"m-0 mt-3 text-lg text-muted\">Warning <b className=\"font-semibold text-fg\">{lim.warn}</b> · Danger <b className=\"font-semibold text-fg\">{lim.danger}</b></p>"
  }
 ],
 "src/components/SidePanel.tsx": [
  {
   "find": "<h2 className=\"m-0 text-sm font-semibold text-dim\">",
   "replace": "<h2 className=\"m-0 text-lg font-semibold text-muted\">"
  },
  {
   "find": "<dt className=\"text-sm font-medium text-dim\">",
   "replace": "<dt className=\"text-base font-medium text-muted\">"
  },
  {
   "find": "'m-0 text-[15px] font-semibold text-fg', r.tone === 'grey' && 'text-dim text-base font-semibold'",
   "replace": "'m-0 text-xl font-semibold text-fg', r.tone === 'grey' && 'text-muted text-lg font-semibold'"
  },
  {
   "find": "min-h-[4.75rem]",
   "replace": "min-h-[5.75rem]"
  },
  {
   "find": "<summary className=\"min-h-11 cursor-pointer text-base font-semibold\">",
   "replace": "<summary className=\"min-h-11 cursor-pointer text-lg font-semibold\">"
  },
  {
   "find": "<p className=\"m-0 text-base\">{last.text}</p>",
   "replace": "<p className=\"m-0 text-lg\">{last.text}</p>"
  },
  {
   "find": "className={cn('m-0 text-base', adv.grey && 'text-dim')}",
   "replace": "className={cn('m-0 text-lg', adv.grey && 'text-muted')}"
  }
 ],
 "src/components/CoChart.tsx": [
  {
   "find": "<h2 className=\"m-0 text-sm font-semibold text-dim\">",
   "replace": "<h2 className=\"m-0 text-lg font-semibold text-muted\">"
  },
  {
   "find": "'m-0 mt-1.5 text-[34px] font-bold leading-tight tracking-tight text-fg' : 'm-0 mt-2 text-lg font-semibold text-dim'",
   "replace": "'m-0 mt-1.5 text-[44px] font-bold leading-tight tracking-tight text-fg' : 'm-0 mt-2 text-xl font-semibold text-muted'"
  },
  {
   "find": "<p className=\"m-0 flex items-center gap-4 text-sm text-dim\">",
   "replace": "<p className=\"m-0 flex items-center gap-4 text-lg text-muted\">"
  },
  {
   "find": "bg-surface px-2 py-1 text-sm font-semibold text-fg",
   "replace": "bg-surface px-2.5 py-1 text-base font-semibold text-fg"
  },
  {
   "find": "px-1 text-sm font-medium text-dim",
   "replace": "px-1 text-base font-medium text-muted"
  },
  {
   "find": "px-1 text-sm font-medium text-level-warning",
   "replace": "px-1 text-base font-medium text-level-warning"
  },
  {
   "find": "<p className=\"mt-2 flex justify-between text-sm text-dim\">",
   "replace": "<p className=\"mt-2 flex justify-between text-base text-muted\">"
  },
  {
   "find": "className=\"relative mt-8 h-32 text-accent\"",
   "replace": "className=\"relative mt-10 h-40 text-accent\""
  },
  {
   "find": "<p role=\"status\" className=\"mt-1 text-base font-semibold\">",
   "replace": "<p role=\"status\" className=\"mt-1 text-lg font-semibold\">"
  }
 ],
 "src/components/ZoneLegend.tsx": [
  {
   "find": "p-3 shadow-lg backdrop-blur xl:w-72",
   "replace": "p-3 shadow-lg backdrop-blur xl:w-80"
  },
  {
   "find": "<h2 className=\"m-0 text-base font-bold\">{zone.label}</h2>",
   "replace": "<h2 className=\"m-0 text-lg font-bold\">{zone.label}</h2>"
  },
  {
   "find": "rounded-lg border px-2 py-0.5 text-sm font-bold",
   "replace": "rounded-lg border px-2 py-0.5 text-base font-bold"
  },
  {
   "find": "rounded-lg border px-2.5 py-1.5 text-sm",
   "replace": "rounded-lg border px-2.5 py-1.5 text-base"
  }
 ],
 "src/components/AudioBar.tsx": [
  {
   "find": "const btn = 'min-h-11 rounded-xl bg-accent px-4 text-base font-bold",
   "replace": "const btn = 'min-h-11 rounded-xl bg-accent px-4 text-lg font-bold"
  },
  {
   "find": "const ghost = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-bold",
   "replace": "const ghost = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-lg font-bold"
  },
  {
   "find": "border-t border-line bg-canvas/60 px-5 py-1.5 text-base text-fg",
   "replace": "border-t border-line bg-canvas/60 px-5 py-2 text-lg text-fg"
  },
  {
   "find": "<span className=\"font-normal text-dim\"> · {clock(left)} left</span>",
   "replace": "<span className=\"font-normal text-muted\"> · {clock(left)} left</span>"
  },
  {
   "find": "<p className=\"text-dim\">Play the test sound first.</p>",
   "replace": "<p className=\"text-muted\">Play the test sound first.</p>"
  },
  {
   "find": "<p className=\"text-dim\">Confirm who wears the jackets first.</p>",
   "replace": "<p className=\"text-muted\">Confirm who wears the jackets first.</p>"
  }
 ],
 "src/components/TopStrip.tsx": [
  {
   "find": "px-3.5 text-base font-semibold text-dim hover:bg-surface-2",
   "replace": "px-3.5 text-lg font-semibold text-muted hover:bg-surface-2"
  },
  {
   "find": "rounded-xl bg-accent px-5 text-base font-bold text-canvas shadow",
   "replace": "rounded-xl bg-accent px-5 text-lg font-bold text-canvas shadow"
  },
  {
   "find": "rounded-xl bg-accent text-sm font-bold text-canvas\">PPE</span>",
   "replace": "rounded-xl bg-accent text-base font-bold text-canvas\">PPE</span>"
  },
  {
   "find": "<span className=\"text-lg font-bold tracking-tight\">{session ?",
   "replace": "<span className=\"text-2xl font-bold tracking-tight\">{session ?"
  },
  {
   "find": "bg-surface-2 px-3 py-0.5 text-base font-bold text-fg\">",
   "replace": "bg-surface-2 px-3 py-0.5 text-lg font-bold text-fg\">"
  },
  {
   "find": "<span className=\"text-base\">This screen stops monitoring.</span>",
   "replace": "<span className=\"text-lg\">This screen stops monitoring.</span>"
  }
 ],
 "src/components/SystemBanners.tsx": [
  {
   "find": "bg-slate-800 px-4 py-1 text-sm font-bold text-white",
   "replace": "bg-slate-800 px-5 py-1.5 text-base font-bold text-white"
  },
  {
   "find": "<span aria-hidden=\"true\">{ICON[b.level]}</span><span>{b.text}</span>",
   "replace": "<span aria-hidden=\"true\">{ICON[b.level]}</span><span className=\"min-w-0 flex-1 basis-40\">{b.text}</span>"
  },
  {
   "find": "flex flex-wrap items-center gap-3 px-5 py-1.5 text-lg font-bold', BOX[b.level])",
   "replace": "flex flex-wrap items-center gap-3 px-5 py-2.5 text-lg font-bold', BOX[b.level])"
  }
 ],
 "tests/alerts_tab.test.tsx": [
  {
   "find": "// Part 29.7: the Dashboard and Alerts tabs, the strip with the worst open item, and Sessions and Settings as pop-ups outside the header.\n// jsdom has no CSS, so \"hidden\" is checked as the class that hides the inactive tab.\n",
   "replace": "// Alerts column: no Dashboard/Alerts tabs and no red strip at the top. The open alerts and system problems sit in a column beside the jacket card.\n// Sessions and Settings are still pop-ups outside the header.\n"
  },
  {
   "find": "describe('the Dashboard and Alerts tabs', () => {\n  it('open on Dashboard; the Alerts panel is the hidden one, and each tab names its panel', () => {\n    load(); render(<LiveScreen />);\n    const dash = screen.getByRole('tab', { name: 'Dashboard' }), al = screen.getByRole('tab', { name: 'Alerts' });\n    expect(dash.getAttribute('aria-selected')).toBe('true'); expect(al.getAttribute('aria-selected')).toBe('false');\n    expect(dash.getAttribute('aria-controls')).toBe('panel-dashboard'); expect(al.getAttribute('aria-controls')).toBe('panel-alerts');\n    expect(screen.getByTestId('panel-alerts').className).toMatch(/\\bhidden\\b/); expect(screen.getByTestId('panel-dashboard').className).not.toMatch(/\\bhidden\\b/);\n    expect(screen.getByTestId('panel-dashboard').contains(screen.getByTestId('grid'))).toBe(true);\n  });\n  it('pressing Alerts swaps the panels, and the arrow keys move between the tabs', () => {\n    load(); render(<LiveScreen />);\n    fireEvent.click(screen.getByRole('tab', { name: 'Alerts' }));\n    expect(screen.getByTestId('panel-dashboard').className).toMatch(/\\bhidden\\b/); expect(screen.getByTestId('panel-alerts').className).not.toMatch(/\\bhidden\\b/); expect(uiStore.getState().tab).toBe('alerts');\n    fireEvent.keyDown(screen.getByRole('tab', { name: 'Alerts' }), { key: 'ArrowLeft' }); expect(uiStore.getState().tab).toBe('dashboard');\n    fireEvent.keyDown(screen.getByRole('tab', { name: 'Dashboard' }), { key: 'ArrowRight' }); expect(uiStore.getState().tab).toBe('alerts');\n  });\n  it('with nothing open there is no strip and no count, and the Alerts tab says all is clear', () => {\n    load(); render(<LiveScreen />);\n    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.queryByTestId('alerts-count')).toBeNull();\n    expect(within(screen.getByTestId('panel-alerts')).getByTestId('alerts-clear').textContent).toContain('No open alerts or system problems');\n  });\n  it('a danger alert shows a red strip with icon and word, a count on the tab, and the card in the Alerts tab', () => {\n    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);\n    const strip = screen.getByTestId('alert-strip');\n    expect(strip.getAttribute('data-level')).toBe('DANGER'); expect(strip.className).toContain('bg-level-danger'); expect(strip.textContent).toContain('✖'); expect(strip.textContent).toContain('DANGER:');\n    expect(screen.getByTestId('alerts-count').textContent).toContain('1');\n    expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('card-n2'))).toBe(true); expect(screen.queryByTestId('alerts-clear')).toBeNull();\n  });\n  it('the strip is a button that opens the Alerts tab', () => {\n    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);\n    fireEvent.click(screen.getByTestId('alert-strip')); expect(uiStore.getState().tab).toBe('alerts'); expect(screen.getByTestId('panel-alerts').className).not.toMatch(/\\bhidden\\b/);\n  });\n  it('the worst item is on the strip and the rest are counted; a warning alone is yellow', () => {\n    load({ open_alerts: [alertBody(1, 'heat', 'WARNING', 1), alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1, 'WARNING'), node(2, 'DANGER')]); const r = render(<LiveScreen />);\n    expect(screen.getByTestId('alert-strip').getAttribute('data-level')).toBe('DANGER'); expect(screen.getByTestId('alert-strip').textContent).toContain('+1 more'); expect(screen.getByTestId('alerts-count').textContent).toContain('2');\n    cleanup(); r.unmount(); load({ open_alerts: [alertBody(1, 'heat', 'WARNING', 1)] }, [node(1, 'WARNING'), node(2)]); render(<LiveScreen />);\n    const s = screen.getByTestId('alert-strip'); expect(s.className).toContain('bg-level-warning'); expect(s.textContent).toContain('▲'); expect(s.textContent).toContain('WARNING:');\n  });\n  it('BASE OFFLINE is on the strip and, in full, in the Alerts tab; an information notice is counted but gets no strip', () => {\n    load({ banners: { ...BAN, base_offline: true } }); const r = render(<LiveScreen />);\n    expect(screen.getByTestId('alert-strip').textContent).toContain('BASE OFFLINE'); expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('banner-base_offline'))).toBe(true);\n    cleanup(); r.unmount(); load({ banners: { ...BAN, host_gap: { gap_s: 2, reason: null } } }); render(<LiveScreen />);\n    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.getByTestId('alerts-count').textContent).toContain('1'); expect(screen.getByTestId('banner-host_gap')).toBeTruthy();\n  });\n  it('under the red NO LIVE DATA screen there is no strip and no banner', () => {\n    load({ banners: { ...BAN, base_offline: true } }); act(() => wdStore.setState({ noData: true, sirenOn: true })); render(<LiveScreen />);\n    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.queryByTestId('banner-base_offline')).toBeNull();\n  });\n});\n\n",
   "replace": "describe('the alerts column beside the jacket card', () => {\n  it('there are no tabs and no strip at the top', () => {\n    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);\n    expect(screen.queryByRole('tablist')).toBeNull(); expect(screen.queryByRole('tab')).toBeNull();\n    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.queryByTestId('alerts-count')).toBeNull();\n  });\n  it('the column sits in the same row as the jacket card, never inside it', () => {\n    load(); render(<LiveScreen />);\n    const col = screen.getByTestId('panel-alerts'), jacket = screen.getByTestId('panel-jacket');\n    expect(col.parentElement).toBe(jacket.parentElement); expect(col.parentElement!.className).toContain('xl:grid-cols-');\n    expect(jacket.contains(screen.getByTestId('grid'))).toBe(true); expect(jacket.contains(col)).toBe(false); expect(col.className).not.toMatch(/\\bhidden\\b/);\n  });\n  it('with nothing open the column says all is clear', () => {\n    load(); render(<LiveScreen />);\n    expect(within(screen.getByTestId('panel-alerts')).getByTestId('alerts-clear').textContent).toContain('No open alerts or system problems');\n  });\n  it('a danger alert puts its card in the column, with its icon and word', () => {\n    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);\n    const card = screen.getByTestId('card-n2'); expect(screen.getByTestId('panel-alerts').contains(card)).toBe(true); expect(card.textContent).toContain('DANGER'); expect(card.textContent).toContain('✖');\n    expect(screen.queryByTestId('alerts-clear')).toBeNull();\n  });\n  it('BASE OFFLINE is listed in full in the column, and so is an information notice', () => {\n    load({ banners: { ...BAN, base_offline: true } }); const r = render(<LiveScreen />);\n    expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('banner-base_offline'))).toBe(true); expect(screen.getByTestId('banner-base_offline').textContent).toContain('BASE OFFLINE');\n    cleanup(); r.unmount(); load({ banners: { ...BAN, host_gap: { gap_s: 2, reason: null } } }); render(<LiveScreen />);\n    expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('banner-host_gap'))).toBe(true); expect(screen.queryByTestId('alerts-clear')).toBeNull();\n  });\n  it('under the red NO LIVE DATA screen there is no banner', () => {\n    load({ banners: { ...BAN, base_offline: true } }); act(() => wdStore.setState({ noData: true, sirenOn: true })); render(<LiveScreen />);\n    expect(screen.queryByTestId('banner-base_offline')).toBeNull();\n  });\n});\n\n"
  }
 ],
 "tests/layout_ui.test.tsx": [
  {
   "find": "expect(screen.getByTestId('panel-alerts').contains(tray)).toBe(true); expect(screen.getByTestId('panel-dashboard').contains(tray)).toBe(false);",
   "replace": "expect(screen.getByTestId('panel-alerts').contains(tray)).toBe(true); expect(screen.getByTestId('panel-jacket').contains(tray)).toBe(false);"
  }
 ],
 "tests/banners_ui.test.tsx": [
  {
   "find": "  it('a rostered node never heard is a grey Not connected card with no level, and says NOT READY before Start monitoring', () => {\n    live({ monitoring_active: false, roster: [{ node_id: 1, alias: 'FF-01', active: 1 }, { node_id: 2, alias: 'FF-02', active: 1 }], nodes: [node(1, 'FF-01', 1000), node(2, 'FF-02', null)] });\n    render(<Shell {...deps()} />);\n    const c = screen.getByTestId('node-FF-02-none'); expect(c.textContent).toContain('Not connected'); expect(c.textContent).toContain('NOT READY');\n    expect(c.className).not.toMatch(/level-/); expect(screen.queryByTestId('node-1')).not.toBeNull(); expect(screen.queryByTestId('node-2')).toBeNull();\n  });\n  it('NOT READY goes once monitoring is active, and a roster row with no node entry still shows its card', () => {\n    live({ monitoring_active: true, roster: [{ node_id: 3, alias: 'FF-03', active: 1 }], nodes: [] }); render(<Shell {...deps()} />);\n    const c = screen.getByTestId('node-FF-03-none'); expect(c.textContent).toContain('Not connected'); expect(c.textContent).not.toContain('NOT READY');\n  });\n",
   "replace": "  it('a rostered node never heard has no row of its own; the jacket card says Not connected and NOT READY before Start monitoring', () => {\n    live({ monitoring_active: false, roster: [{ node_id: 1, alias: 'FF-01', active: 1 }, { node_id: 2, alias: 'FF-02', active: 1 }], nodes: [node(1, 'FF-01', 1000), node(2, 'FF-02', null)] });\n    render(<Shell {...deps()} />);\n    expect(screen.queryByTestId('node-FF-02-none')).toBeNull(); expect(screen.queryByTestId('node-1')).not.toBeNull(); expect(screen.queryByTestId('node-2')).toBeNull();\n    expect(screen.queryByText(/NOT READY/)).toBeNull(); // the row that said it is gone\n    cleanup(); live({ monitoring_active: false, roster: [{ node_id: 2, alias: 'FF-02', active: 1 }], nodes: [node(2, 'FF-02', null)] }); render(<Shell {...deps()} />);\n    const h = screen.getByTestId('jacket-header'); expect(h.textContent).toContain('FF-02'); expect(h.textContent).toContain('Not connected'); expect(h.textContent).toContain('Not ready');\n  });\n  it('Not ready goes once monitoring is active', () => {\n    live({ monitoring_active: true, roster: [{ node_id: 3, alias: 'FF-03', active: 1 }], nodes: [node(3, 'FF-03', null)] }); render(<Shell {...deps()} />);\n    expect(screen.queryByTestId('node-FF-03-none')).toBeNull(); const h = screen.getByTestId('jacket-header'); expect(h.textContent).toContain('Not connected'); expect(h.textContent).not.toContain('Not ready');\n  });\n"
  }
 ],
 "tests/sidepanel_ui.test.tsx": [
  {
   "find": "expect(a.className).toContain('text-dim');",
   "replace": "expect(a.className).toContain('text-muted'); // the grey of the jacket card (was text-dim)"
  }
 ]
};

const plan = [];
let failed = false;
for (const rel of Object.keys(EDITS)) {
  const file = path.join(base, rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); failed = true; continue; }
  const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n');
  let text = raw.replace(/\r\n/g, '\n'), applied = 0, skipped = 0;
  for (const e of EDITS[rel]) {
    const n = text.split(e.find).length - 1;
    const done = e.replace === '' ? n === 0 : text.includes(e.replace);
    if (done) skipped++;
    else if (n === 1) { text = text.replace(e.find, () => e.replace); applied++; }
    else { console.error(`✖ ${rel}: expected 1 match, found ${n} for:\n    ${e.find.slice(0, 100).replace(/\n/g, '⏎')}`); failed = true; }
  }
  plan.push({ rel, file, raw, out: crlf ? text.replace(/\n/g, '\r\n') : text, applied, skipped });
}
if (failed) { console.error('\nNothing was written. The files differ from what this patch expects (send me the latest zip and I will adjust it).'); process.exit(1); }

for (const p of plan) {
  if (p.applied === 0) { console.log(`= ${p.rel}: already patched (${p.skipped} edit${p.skipped === 1 ? '' : 's'} skipped)`); continue; }
  if (CHECK) { console.log(`~ ${p.rel}: would apply ${p.applied} edit${p.applied === 1 ? '' : 's'}`); continue; }
  const bak = p.file + '.bak-alertscol';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, p.raw);
  fs.writeFileSync(p.file, p.out);
  console.log(`✔ ${p.rel}: applied ${p.applied}, skipped ${p.skipped}`);
}
console.log(CHECK ? '\nCheck only, no files changed.' : '\nDone. In dashboard/ run: npm test, npm run typecheck, then look at the live screen.');
