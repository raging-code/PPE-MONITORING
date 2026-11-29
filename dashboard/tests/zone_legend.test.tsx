// @vitest-environment jsdom
// Requirements: REQ-UI-005, REQ-UI-007
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import ZoneLegend, { ZoneInfo } from '../src/components/ZoneLegend.tsx';
import { HOTSPOTS, type HotspotState, type Tone } from '../src/jacket/hotspots.ts';
import { zoneStates } from '../src/jacket/zones.ts';

afterEach(cleanup);
const states = (over: Record<string, [Tone, string]> = {}): HotspotState[] => HOTSPOTS.map((h) => ({ id: h.id, label: h.label, tone: over[h.id]?.[0] ?? 'neutral', word: over[h.id]?.[1] ?? 'fine' }));

describe('the boxes of the 3D jacket (press for details)', () => {
  it('the keyboard list has four boxes, each with an icon and a word, and names the part that is not fine', () => {
    render(<ZoneLegend zones={zoneStates(states({ wrist_module: ['warning', 'wrist lost'] }))} focus={null} onFocus={() => {}} alias="FF-01" />);
    expect(within(screen.getByTestId('zones')).getAllByRole('listitem')).toHaveLength(4);
    const w = screen.getByTestId('zone-wrist'); expect(w.getAttribute('data-tone')).toBe('warning');
    expect(w.textContent).toContain('▲ Check'); expect(w.textContent).toContain('Wrist Module & Connector: wrist lost');
    expect(screen.getByTestId('zone-sensors').textContent).toContain('✓ OK');
  });
  it('a press marks the box and a second press clears it', () => {
    const onFocus = vi.fn();
    const { rerender } = render(<ZoneLegend zones={zoneStates(states())} focus={null} onFocus={onFocus} alias="FF-01" />);
    fireEvent.click(within(screen.getByTestId('zone-sensors')).getByRole('button')); expect(onFocus).toHaveBeenLastCalledWith('sensors');
    rerender(<ZoneLegend zones={zoneStates(states())} focus="sensors" onFocus={onFocus} alias="FF-01" />);
    expect(within(screen.getByTestId('zone-sensors')).getByRole('button').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(screen.getByTestId('zone-sensors')).getByRole('button')); expect(onFocus).toHaveBeenLastCalledWith(null);
  });
  it('the info card lists every part of the pressed box with its state, and Close calls back', () => {
    const onClose = vi.fn(), zone = zoneStates(states({ battery: ['warning', '9% LOW'], radio_node: ['grey', 'weak signal'] })).find((z) => z.id === 'controller')!;
    render(<ZoneInfo zone={zone} onClose={onClose} />);
    const card = screen.getByTestId('zone-info'); expect(card.textContent).toContain('Controller box'); expect(card.textContent).toContain('▲ Check');
    expect(within(card).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByTestId('part-battery').textContent).toContain('9% LOW'); expect(screen.getByTestId('part-radio_node').textContent).toContain('? weak signal'); expect(screen.getByTestId('part-buzzer_led').textContent).toContain('✓ fine');
    fireEvent.click(screen.getByRole('button', { name: 'Close details' })); expect(onClose).toHaveBeenCalled();
  });
});
