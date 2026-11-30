// patch-part4c-fix-optional-test.mjs
// Fixes dashboard/tests/optional_profile.test.tsx (test bug only, no app code): "FFR-03" is on the screen twice (table cell and the jacket dropdown option),
// so findByText failed with "Found multiple elements". The tests now look for the table cell. Safe to re-run. Undo: --revert
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const P = 'dashboard/tests/optional_profile.test.tsx', ROOT = process.cwd(), F = join(ROOT, P), B = join(ROOT, '.patch-backups/part4c-fix-optional-test', P);
if (process.argv.includes('--revert')) { if (existsSync(B)) { copyFileSync(B, F); console.log('[revert] restored ' + P); } else console.log('[skip] no backup'); process.exit(0); }
if (!existsSync(F)) { console.error('[FAIL] ' + P + ' not found. Run from the repository root.'); process.exit(1); }
let t = readFileSync(F, 'utf8'); const crlf = t.includes('\r\n'); if (crlf) t = t.replace(/\r\n/g, '\n');
const A1 = "const tr = (await within(panel).findByText('FFR-03')).closest('tr') as HTMLElement;", R1 = "const tr = (await within(panel).findByRole('cell', { name: 'FFR-03' })).closest('tr') as HTMLElement;";
const A2 = "await screen.findByText('FFR-03');", R2 = "await screen.findByRole('cell', { name: 'FFR-03' });";
const n1 = t.split(A1).length - 1, n2 = t.split(A2).length - 1;
if (n1 === 0 && n2 === 0 && t.includes(R1)) { console.log('[ok] already applied'); process.exit(0); }
if (n1 !== 1 || n2 !== 2) { console.error(`[FAIL] expected 1 and 2 matches, found ${n1} and ${n2}. NOTHING written. Send me this line.`); process.exit(1); }
t = t.split(A1).join(R1).split(A2).join(R2);
if (!existsSync(B)) { mkdirSync(dirname(B), { recursive: true }); copyFileSync(F, B); console.log('[backup] ' + P); }
writeFileSync(F, crlf ? t.replace(/\n/g, '\r\n') : t, 'utf8'); console.log('[patch] ' + P + ': 3 lookups now use the table cell');
console.log('\nDone. In dashboard/:  npx vitest run tests/optional_profile.test.tsx');
