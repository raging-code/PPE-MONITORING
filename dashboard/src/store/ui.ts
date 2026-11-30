// Screen state that is not host data: the selected jacket, minimized cards and dismissed estimates.
// Nothing here is written by an incoming message, so a new alert can never switch the selected jacket (3.3).
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';

export type Tab = 'dashboard' | 'alerts'; // part 29.7: which tab of the live screen is open
export interface UiState {
  tab: Tab;
  selected: number | null;
  minimized: Record<string, string>; // card key -> card signature when minimized; a new raise or a higher level reopens it
  dismissed: Record<number, true>;
  bannerSeen: Record<string, string>; // system problem kind -> its text when the pop-up for it was closed; a changed text pops up again
  popupClosed: Record<string, string>; // card key -> card signature when its pop-up row was closed. The card itself stays in the Alerts tab; a new raise or a higher level pops up again
}
export const uiStore = createStore<UiState>(() => ({ tab: 'dashboard', selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {} }));
export const useUi = <T,>(pick: (s: UiState) => T): T => useStore(uiStore, pick);

export const setTab = (tab: Tab) => uiStore.setState({ tab });
export const selectNode = (id: number) => uiStore.setState({ selected: id });
export const minimizeCard = (key: string, sig: string) => uiStore.setState((s) => ({ minimized: { ...s.minimized, [key]: sig } }));
export const restoreCard = (key: string) => uiStore.setState((s) => { const m = { ...s.minimized }; delete m[key]; return { minimized: m }; });
export const dismissAlerts = (ids: number[]) => uiStore.setState((s) => ({ dismissed: { ...s.dismissed, ...Object.fromEntries(ids.map((i) => [i, true as const])) } }));
export const seeBanner = (kind: string, text: string) => uiStore.setState((s) => ({ bannerSeen: { ...s.bannerSeen, [kind]: text } })); // closes the pop-up of a system problem only; the problem stays listed
export const closePopup = (key: string, sig: string) => uiStore.setState((s) => ({ popupClosed: { ...s.popupClosed, [key]: sig } })); // closes the pop-up row of an alert card only: the card is not minimized
