// @vitest-environment jsdom
// Requirements: REQ-UI-005, REQ-UI-007
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import ZoneLegend from '../src/components/ZoneLegend.tsx';
import { HOTSPOTS, type HotspotState, type Tone } from '../src/jacket/hotspots.ts';
import { zoneStates } from '../src/jacket/zones.ts';

afterEach(cleanup);
const states = (over: Record<string, [Tone, string]> = {}): HotspotState[] => HOTSPOTS.map((h) => ({ id: h.id, label: h.label, tone: over[h.id]?.[0] ?? 'neutral', word: over[h.id]?.[1] ?? 'fine' }));

describe('jacket status next to the 3D jacket', () => {
  it('shows four places, each with an icon and a word, and names the part that is not fine', () => {
    render(<ZoneLegend zones={zoneStates(states({ wrist_module: ['warning', 'wrist lost'] }))} focus={null} onFocus={() => {}} alias="FF-01" />);
    expect(within(screen.getByTestId('zones')).getAllByRole('listitem')).toHaveLength(4);
    const w = screen.getByTestId('zone-wrist'); expect(w.getAttribute('data-tone')).toBe('warning');
    expect(w.textContent).toContain('▲ Check'); expect(w.textContent).toContain('Wrist Module & Connector: wrist lost');
    expect(screen.getByTestId('zone-sensors').textContent).toContain('✓ OK');
  });
  it('a press marks the place and a second press clears it', () => {
    const onFocus = vi.fn();
    const { rerender } = render(<ZoneLegend zones={zoneStates(states())} focus={null} onFocus={onFocus} alias="FF-01" />);
    fireEvent.click(within(screen.getByTestId('zone-sensors')).getByRole('button')); expect(onFocus).toHaveBeenLastCalledWith('sensors');
    rerender(<ZoneLegend zones={zoneStates(states())} focus="sensors" onFocus={onFocus} alias="FF-01" />);
    expect(within(screen.getByTestId('zone-sensors')).getByRole('button').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(screen.getByTestId('zone-sensors')).getByRole('button')); expect(onFocus).toHaveBeenLastCalledWith(null);
  });
});
