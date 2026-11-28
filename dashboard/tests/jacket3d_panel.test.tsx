// @vitest-environment jsdom
// Requirements: REQ-UI-005, REQ-UI-006
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import JacketView from '../src/components/JacketView.tsx';

const node = { node_id: 1, alias: 'FF-01', last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0, level: 'NORMAL', link_state: 'ok', status2: 2, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null } as never;
afterEach(cleanup);

describe('JacketView with the 3D jacket', () => {
  it('where WebGL cannot draw (jsdom), the nine rows are shown and the 3D part is left out without a message', () => {
    render(<JacketView node={node} alerts={[]} limits={{ bat_warn_pct: 10, co_clamp_max_ppm: 500 }} />);
    expect(within(screen.getByTestId('grid')).getAllByRole('listitem')).toHaveLength(9);
    expect(screen.queryByTestId('jacket3d')).toBeNull(); expect(screen.queryByTestId('jacket3d-fallback')).toBeNull();
  });
});
