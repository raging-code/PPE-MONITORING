// Part 3: the consent form inside Settings. It shows the text and the two choices; what Accept and Decline do to the Add firefighter form is decided in SettingsPanel.
import { CONSENT_FORM_VERSION, CONSENT_PARAGRAPHS, CONSENT_TITLE } from '../lib/consentText.ts';

export type ConsentChoice = 'accepted' | 'declined' | null;
const BTN_BASE = 'min-h-11 whitespace-nowrap rounded-xl border px-[18px] text-[17px] font-semibold disabled:opacity-50';
const SOLID = `${BTN_BASE} border-accent bg-accent text-canvas hover:opacity-90`;
const SOFT_DANGER = `${BTN_BASE} border-red-400/50 bg-surface-2 text-red-400 hover:border-red-400`;
const ROW = 'grid gap-4 border-t border-rule px-6 py-7 md:grid-cols-[160px_minmax(0,1fr)] md:gap-6 md:px-10 md:py-9';

const STATUS: Record<'none' | 'accepted' | 'declined', string> = {
  none: 'Not answered yet. Choose Accept or Decline.',
  accepted: `Accepted. The consent box and the form version (${CONSENT_FORM_VERSION}) in Add firefighter are filled in. The witness name is still needed.`,
  declined: 'Declined. A firefighter cannot be added until consent is accepted.',
};

export default function ConsentForm({ choice, busy, onAccept, onDecline }: { choice: ConsentChoice; busy: boolean; onAccept: () => void; onDecline: () => void }) {
  return (
    <section aria-label="Consent agreement" className={ROW}>
      <h3 className="text-xl font-bold">Consent form</h3>
      <div className="min-w-0 space-y-4">
        <p className="m-0 text-muted">Read this to the firefighter before adding them. Their answer applies to the firefighter you add next.</p>
        <div role="region" aria-label="Consent form text" tabIndex={0} className="sleek-scroll max-h-72 space-y-3 overflow-y-auto rounded-xl border border-rule bg-surface-2 p-5">
          <h4 className="m-0 text-lg font-bold">{CONSENT_TITLE}</h4>
          <p className="m-0 text-muted">Form version {CONSENT_FORM_VERSION}</p>
          {CONSENT_PARAGRAPHS.map((p) => <p key={p} className="m-0">{p}</p>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={SOLID} aria-pressed={choice === 'accepted'} disabled={busy} onClick={onAccept}>Accept</button>
          <button type="button" className={SOFT_DANGER} aria-pressed={choice === 'declined'} disabled={busy} onClick={onDecline}>Decline</button>
        </div>
        <p data-testid="consent-status" data-choice={choice ?? 'none'} aria-live="polite" className="m-0 font-semibold">{STATUS[choice ?? 'none']}</p>
      </div>
    </section>
  );
}
