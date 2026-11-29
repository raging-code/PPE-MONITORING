// @vitest-environment jsdom
// Requirements: REQ-AUD-001
// ADR 0085 (replaces the reload rule of ADR 0083): the jacket confirmation is a click of this page in this shift and is never kept. A reload, a confirmation of "nobody" and an old stored value
// must not make the page look confirmed.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { FirefighterRow } from '../src/api/firefighters.ts';

const ROW = (id: number, node: number | null) => ({ firefighter_id: id, alias: 'FFR-0' + id, full_name: 'Person ' + id, sex: null, age_years: 30, height_cm: 170, weight_kg: 70, resting_hr: 60, max_hr: null, smoker: false, years_service: null, consent_ts: 1, consent_form_version: 'v1', active: true, node_id: node }) as unknown as FirefighterRow;
// A reload is a fresh copy of the module: the store starts again from nothing.
const reload = async () => { vi.resetModules(); return import('../src/store/wearers.ts'); };
beforeEach(() => { window.sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('the jacket confirmation is never assumed', () => {
  it('starts unconfirmed, also when nobody wears a jacket (an empty string is not a confirmation)', async () => {
    const a = await reload(); a.setWearers([ROW(1, null), ROW(2, null)]); expect(a.wearerStore.getState().confirmedSig).toBeNull(); expect(a.startBlocked(a.wearerStore.getState())).toBe(true);
  });
  it('a click confirms, and nothing is written to sessionStorage', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); expect(a.startBlocked(a.wearerStore.getState())).toBe(false);
    expect(window.sessionStorage.getItem(a.CONFIRM_KEY)).toBeNull(); expect(window.sessionStorage.length).toBe(0);
  });
  it('a reload asks again, also after a confirmation of "nobody"', async () => {
    const a = await reload(); a.setWearers([ROW(1, null)]); a.confirmWearers(); expect(a.startBlocked(a.wearerStore.getState())).toBe(false);
    const b = await reload(); b.setWearers([ROW(1, null)]); expect(b.startBlocked(b.wearerStore.getState())).toBe(true);
  });
  it('a value that version 0083 stored does not confirm anything and is removed', async () => {
    window.sessionStorage.setItem('ppe-wearers-confirmed', ''); const a = await reload(); a.setWearers([ROW(1, null)]);
    expect(a.startBlocked(a.wearerStore.getState())).toBe(true); expect(window.sessionStorage.getItem('ppe-wearers-confirmed')).toBeNull();
  });
  it('Change (unconfirm) and Log out both open the check again', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); a.unconfirmWearers(); expect(a.startBlocked(a.wearerStore.getState())).toBe(true);
    a.confirmWearers(); a.resetWearers(); a.setWearers([ROW(1, 1)]); expect(a.startBlocked(a.wearerStore.getState())).toBe(true);
  });
  it('a change of who wears what after a click still makes the confirmation lapse', async () => {
    const a = await reload(); a.setWearers([ROW(1, 1)]); a.confirmWearers(); a.setWearers([ROW(1, null), ROW(2, 1)]); expect(a.startBlocked(a.wearerStore.getState())).toBe(true);
  });
  it('storage that refuses never throws', async () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied'); });
    const a = await reload(); a.setWearers([ROW(1, 1)]);
    expect(() => a.confirmWearers()).not.toThrow(); expect(a.startBlocked(a.wearerStore.getState())).toBe(false); expect(() => a.resetWearers()).not.toThrow();
  });
});
