// Part 3: the consent form is a pop-up. The "Consent form" button inside Add firefighter opens it, and the firefighter answers Accept or Decline there.
// What Accept and Decline do to the Add firefighter form is decided in SettingsPanel. Close (the X, Escape or a click outside) shuts the pop-up without an answer.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CONSENT_FORM_VERSION, CONSENT_PARAGRAPHS, CONSENT_TITLE } from '../lib/consentText.ts';

export type ConsentChoice = 'accepted' | 'declined' | null;
const BTN_BASE = 'min-h-11 whitespace-nowrap rounded-xl border px-[18px] text-[17px] font-semibold disabled:opacity-50';
const SOLID = `${BTN_BASE} border-accent bg-accent text-canvas hover:opacity-90`;
const SOFT_DANGER = `${BTN_BASE} border-red-400/50 bg-surface-2 text-red-400 hover:border-red-400`;

const STATUS: Record<'none' | 'accepted' | 'declined', string> = {
  none: 'Not answered yet.',
  accepted: `Accepted. The consent box and the form version (${CONSENT_FORM_VERSION}) are filled in. The witness name is still needed.`,
  declined: 'Declined. A firefighter cannot be added until consent is accepted.',
};
export const consentStatus = (choice: ConsentChoice): string => STATUS[choice ?? 'none'];

// Drawn in document.body (like Settings) so it sits in the middle of the screen over a dimmed, blurred page, above the Settings pop-up.
export default function ConsentForm({ busy, onAccept, onDecline, onClose }: { busy: boolean; onAccept: () => void; onDecline: () => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div role="presentation" className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label="Consent agreement" className="flex max-h-[88dvh] w-full max-w-[720px] flex-col gap-4 rounded-3xl border border-rule bg-surface p-6 text-[17px] leading-normal text-fg md:p-8">
        <div className="flex items-start justify-between gap-4">
          <h3 className="m-0 text-2xl font-bold">Consent form</h3>
          <button type="button" aria-label="Close consent form" className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-rule bg-transparent text-xl text-muted hover:bg-surface-2 hover:text-fg" onClick={onClose}>✕</button>
        </div>
        <p className="m-0 text-muted">Read this to the firefighter before adding them. Their answer applies to the firefighter you add next.</p>
        <div role="region" aria-label="Consent form text" tabIndex={0} className="sleek-scroll min-h-0 flex-1 overflow-y-auto rounded-xl border border-rule bg-surface-2 p-5 md:p-6">
          <h4 className="m-0 text-xl font-bold leading-snug">{CONSENT_TITLE}</h4>
          <p className="mb-5 mt-1 border-b border-rule pb-4 text-[15px] text-muted">Form version {CONSENT_FORM_VERSION}</p>
          <div className="flex flex-col gap-4 leading-relaxed">
            {CONSENT_PARAGRAPHS.map((p) => <p key={p} className="m-0">{p}</p>)}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={SOLID} disabled={busy} onClick={onAccept}>Accept</button>
          <button type="button" className={SOFT_DANGER} disabled={busy} onClick={onDecline}>Decline</button>
        </div>
      </section>
    </div>, document.body);
}
