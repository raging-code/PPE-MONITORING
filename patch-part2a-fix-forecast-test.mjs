// patch-part2a-fix-forecast-test.mjs
// Fixes one wrong assertion in dashboard/tests/co_forecast.test.tsx (a test bug, not a code bug).
// The test said "the Untrained text has no digit", but the text is "CO forecast (5 min): Untrained (Insufficient data)", which holds the 5 of "5 min".
// The real rule is: an unreliable CO sensor shows no forecast VALUE. The test now checks that no ppm value and not the forecast number (42) appear.
// Run from the repository root:  node patch-part2a-fix-forecast-test.mjs     Then: cd dashboard && npx vitest run
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const P = 'dashboard/tests/co_forecast.test.tsx';
if (!existsSync(P)) { console.error('Run this from the repository root. ' + P + ' not found.'); process.exit(1); }
let t = readFileSync(P, 'utf8'); const crlf = t.includes('\r\n'); if (crlf) t = t.replace(/\r\n/g, '\n');
const find = 'expect(r.sub?.text).not.toMatch(/\\d/);', repl = 'expect(r.sub?.text).not.toMatch(/ppm|42/);';
if (t.includes(repl)) { console.log('[ok] already fixed'); process.exit(0); }
if (t.split(find).length - 1 !== 1) { console.error('[FAIL] the line was not found exactly once. Nothing changed.'); process.exit(1); }
t = t.replace(find, () => repl);
writeFileSync(P, crlf ? t.replace(/\n/g, '\r\n') : t, 'utf8'); console.log('[patch] ' + P);
