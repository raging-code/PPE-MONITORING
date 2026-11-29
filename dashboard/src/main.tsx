import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { canDraw } from './jacket/placement.ts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Perf-3d: while the browser is idle, fetch the 3D code and the jacket file, so the Dashboard usually finds them ready. loadJacket() keeps its promise, so the 3D view
// reuses this very download. Nothing happens in a browser that cannot draw WebGL, and a failure here is silent (the 3D view reports its own).
if (canDraw()) {
  const warm = () => {
    import('./components/Jacket3D.tsx').catch(() => undefined);
    import('./jacket/model.ts').then((m) => m.loadJacket()).catch(() => undefined);
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 500);
}
