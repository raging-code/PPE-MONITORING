// @vitest-environment jsdom
// Requirements: REQ-AUD-001
// The jacket confirmation survives a page reload (sessionStorage) and still lapses when anyone changes who wears what.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { FirefighterRow } from '../src/api/firefighters.ts';

const ROW = (id: number, node: number | null) => ({ firefighter_id: id, alias: 'FFR-0' + id, full_name: 'Person ' + id, sex: null, age_years: 30, height_cm: 170, weight_kg: 70, resting_hr: 60, max_hr: null, smoker: false, years_service: null, consent_ts: 1, consent_form_version: 'v1', active: true, node_id: node }) as unknown as FirefighterRow;
// A reload is a fresh copy of the module: the store starts again from whatever sessionStorage holds.
const reload = async () => { vi.resetModules(); return import('../src/store/wearers.ts'); };
beforeEach(() => { window.sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('the jacket confirmation after a reload', () => {
  it('is still confirmed when the same people wear the same jackets', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1), ROW(2, null)]); expect(a.startBlocked(a.wearerStore.getState())).toBe(true);
    a.confirmWearers(); expect(window.sessionStorage.getItem(a.CONFIRM_KEY)).toBe('1:1');
    const b = await reload(); b.setWearers([ROW(1, 1), ROW(2, null)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(false);
  });
  it('asks again when someone changed who wears what, even across a reload', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers();
    const b = await reload(); b.setWearers([ROW(1, null), ROW(2, 1)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('Log out forgets it, so the next login asks again', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); a.resetWearers();
    expect(window.sessionStorage.getItem(a.CONFIRM_KEY)).toBeNull();
    const b = await reload(); b.setWearers([ROW(1, 1)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('a new browser session starts without it', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); window.sessionStorage.clear(); // what closing the tab does
    const b = await reload(); b.setWearers([ROW(1, 1)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('storage that refuses falls back to memory only and never throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied'); });
    const a = await reload(); a.setWearers([ROW(1, 1)]);
    expect(() => a.confirmWearers()).not.toThrow(); expect(a.startBlocked(a.wearerStore.getState())).toBe(false);
    expect(() => a.resetWearers()).not.toThrow();
  });
});
