// Simulation tester: where the floating button sits and where its panel opens. Pure, apart from the two localStorage helpers.
export interface Pos { x: number; y: number }
export const FAB = 56; // the round button is 56 px (size-14)
export const MARGIN = 8;
const KEY = 'ppe.sim.pos';

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));

// Keeps the whole button inside the window.
export const clampPos = (p: Pos, vw: number, vh: number): Pos => ({ x: clamp(p.x, MARGIN, vw - FAB - MARGIN), y: clamp(p.y, MARGIN, vh - FAB - MARGIN) });

// First place: bottom left, because the alert pop-up uses the bottom right.
export const defaultPos = (vw: number, vh: number): Pos => clampPos({ x: 16, y: vh - FAB - 16 }, vw, vh);

export function loadPos(): Pos | null {
  try {
    const j = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Pos> | null;
    return j && Number.isFinite(j.x) && Number.isFinite(j.y) ? { x: Number(j.x), y: Number(j.y) } : null;
  } catch { return null; }
}
export function savePos(p: Pos): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage is blocked: the button starts at the default place next time */ }
}

// The panel opens below the button when the button is in the top half and above it otherwise, and is shifted sideways so it stays inside the window.
// left is relative to the button.
export function panelPlacement(p: Pos, vw: number, vh: number): { below: boolean; left: number; width: number; maxH: number } {
  const width = Math.max(240, Math.min(400, vw - 2 * MARGIN));
  const below = p.y + FAB / 2 < vh / 2;
  const room = below ? vh - (p.y + FAB) - 2 * MARGIN : p.y - 2 * MARGIN;
  return { below, left: clamp(p.x, MARGIN, vw - width - MARGIN) - p.x, width, maxH: Math.max(180, room) };
}
