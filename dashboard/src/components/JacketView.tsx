import { Component, Fragment, type ComponentType, type ReactNode } from 'react';
import type { GridProps } from './ComponentGrid.tsx';
import JacketPanel from './JacketPanel.tsx'; // ADR 0078: the 3D jacket over the rows

// Error boundary of the jacket view (3.7): if the grid cannot draw, only the grid is replaced by a line. Readings, cards, pop-ups
// and Resolve are outside this boundary and never depend on it.
// Part 29.6: the readings now sit inside the jacket card, so a failed grid still shows them (`after`) beside its one line.
export class Boundary extends Component<{ children: ReactNode; text?: string; after?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('Jacket view failed', e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <><p role="status" data-testid="jacket-fallback" className="rounded-card border-2 border-dashed border-stale-text p-4 text-base font-semibold">{this.props.text ?? 'Jacket view unavailable'}</p>{this.props.after}</>;
  }
}
// key = node id: a failure on one responder does not hide the grid of the next one.
// Part 29.6: children (the readings) go inside the default jacket card, under the 3D stage; a custom grid does not take them, so they follow it.
export default function JacketView({ grid, children, ...props }: GridProps & { grid?: ComponentType<GridProps>; children?: ReactNode }): ReactNode {
  if (!grid) return <Boundary key={props.node.node_id} after={children}><JacketPanel {...props}>{children}</JacketPanel></Boundary>;
  const Grid = grid;
  return <Fragment key={props.node.node_id}><Boundary><Grid {...props} /></Boundary>{children}</Fragment>;
}
