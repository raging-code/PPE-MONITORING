// patch-consent-text-layout.mjs
// Run it from the repo root (the folder that contains dashboard/, host/ and start-simulation.bat), AFTER patch-consent-popup.mjs:
//   node patch-consent-text-layout.mjs          apply
//   node patch-consent-text-layout.mjs --dry    show what would change, write nothing
//   node patch-consent-text-layout.mjs --undo   restore the files it changed
//
// What it changes:
//  1. The consent text no longer has [FILL IN] parts: the alias map holder, the retention period and the contact are written in.
//  2. The consent pop-up layout: the paragraphs had no space between them. Now there is a clear title, the form version under it
//     with a thin line, and a gap between paragraphs.
// Files: dashboard/src/components/ConsentForm.tsx, dashboard/src/lib/consentText.ts.
import fs from 'node:fs';
import path from 'node:path';

const EDITS = [
 {
  "file": "dashboard/src/components/ConsentForm.tsx",
  "old": "        <div role=\"region\" aria-label=\"Consent form text\" tabIndex={0} className=\"sleek-scroll min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl border border-rule bg-surface-2 p-5\">\n          <h4 className=\"m-0 text-lg font-bold\">{CONSENT_TITLE}</h4>\n          <p className=\"m-0 text-muted\">Form version {CONSENT_FORM_VERSION}</p>\n          {CONSENT_PARAGRAPHS.map((p) => <p key={p} className=\"m-0\">{p}</p>)}\n        </div>",
  "neu": "        <div role=\"region\" aria-label=\"Consent form text\" tabIndex={0} className=\"sleek-scroll min-h-0 flex-1 overflow-y-auto rounded-xl border border-rule bg-surface-2 p-5 md:p-6\">\n          <h4 className=\"m-0 text-xl font-bold leading-snug\">{CONSENT_TITLE}</h4>\n          <p className=\"mb-5 mt-1 border-b border-rule pb-4 text-[15px] text-muted\">Form version {CONSENT_FORM_VERSION}</p>\n          <div className=\"flex flex-col gap-4 leading-relaxed\">\n            {CONSENT_PARAGRAPHS.map((p) => <p key={p} className=\"m-0\">{p}</p>)}\n          </div>\n        </div>"
 },
 {
  "file": "dashboard/src/lib/consentText.ts",
  "old": "// Part 3: the consent form shown in Settings. THIS TEXT IS A PLACEHOLDER: replace it with your real form.\n",
  "neu": "// Part 3: the consent form shown in the pop-up of Add firefighter. The contact, holder and retention lines are filled in for this project.\n"
 },
 {
  "file": "dashboard/src/lib/consentText.ts",
  "old": "// Every [FILL IN] is a decision for people (see docs/data-governance.md), not for the software.\n",
  "neu": "// Who holds the map, how long it is kept and who to contact are decisions for people (see docs/data-governance.md), not for the software.\n"
 },
 {
  "file": "dashboard/src/lib/consentText.ts",
  "old": "Who holds the map between your alias and you: [FILL IN: name, role].'",
  "neu": "Who holds the map between your alias and you: Jerome Ereve, Software Developer.'"
 },
 {
  "file": "dashboard/src/lib/consentText.ts",
  "old": "How long it is kept: [FILL IN: retention period]. Questions, access and deletion requests go to [FILL IN: data protection contact].'",
  "neu": "How long it is kept: until the project team has satisfied the assessment panel and passed the subject Practice & Design 2. Questions, access and deletion requests go to Jerome Ereve (Software Developer), erevejeromeryan@gmail.com.'"
 }
];

const args = process.argv.slice(2), DRY = args.includes('--dry'), UNDO = args.includes('--undo');
const BK = path.join('.patch-backups', 'consent-text-layout');
const fail = (m) => { console.error('PATCH FAILED, nothing written: ' + m); process.exit(1); };
const files = [...new Set(EDITS.map((e) => e.file))];
for (const f of files) if (!fs.existsSync(f)) fail('missing ' + f + '. Run this from the repo root.');

if (UNDO) {
  for (const f of files) {
    const b = path.join(BK, f);
    if (!fs.existsSync(b)) { console.log('[undo] no backup for ' + f + ', skipped'); continue; }
    fs.copyFileSync(b, f); console.log('[undo] restored ' + f);
  }
  process.exit(0);
}

const out = {}, notes = [];
for (const f of files) {
  const raw = fs.readFileSync(f, 'utf8'), crlf = raw.includes('\r\n');
  let text = crlf ? raw.replace(/\r\n/g, '\n') : raw, changed = false;
  for (const [i, e] of EDITS.filter((x) => x.file === f).entries()) {
    const n = text.split(e.old).length - 1;
    if (e.neu !== '' && text.includes(e.neu)) notes.push('[skip] ' + f + ' edit ' + (i + 1) + ' already applied');
    else if (n === 1) { text = text.replace(e.old, () => e.neu); changed = true; }
    else if (n === 0 && e.neu === '') notes.push('[skip] ' + f + ' edit ' + (i + 1) + ' already applied');
    else fail(f + ' edit ' + (i + 1) + ' does not match this version of the file (found ' + n + ' times). Send me the current file.');
  }
  if (changed) out[f] = crlf ? text.replace(/\n/g, '\r\n') : text;
}
notes.forEach((n) => console.log(n));
for (const f of Object.keys(out)) {
  console.log((DRY ? '[dry] would patch ' : '[patch] ') + f);
  if (DRY) continue;
  const b = path.join(BK, f);
  if (!fs.existsSync(b)) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(f, b); }
  fs.writeFileSync(f, out[f]);
}
if (!Object.keys(out).length) console.log('Nothing to do: already applied.');
else if (!DRY) console.log('Done. Next: cd dashboard; npm run typecheck; npm test; npm run build; then Ctrl+Shift+R in the browser.');
