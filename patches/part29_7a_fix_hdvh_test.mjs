// patches/part29_7a_fix_hdvh_test.mjs  (run from repo root: node patches/part29_7a_fix_hdvh_test.mjs [--dry])
// Fixes a pattern in tests/layout_ui.test.tsx from part29_7: \bh-dvh\b also matches inside "min-h-dvh" (a hyphen is a word boundary), so the test failed on the correct class.
// Test file only; no app code changes.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const plan = [];
const abs = (p) => path.join(ROOT, p);
const replace = (p, oldStr, newStr, gone = null) => plan.push({ op: 'replace', p, oldStr, newStr, gone });
const write = (p, text) => plan.push({ op: 'write', p, text });
function apply() {
  const state = new Map(), log = [];
  const get = (p) => state.has(p) ? state.get(p) : (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  for (const s of plan) {
    const cur = get(s.p);
    if (s.op === 'write') {
      if (cur === s.text) log.push(`skip      ${s.p} (already applied)`);
      else { state.set(s.p, s.text); log.push(`${cur === null ? 'create' : 'overwrite'}  ${s.p}`); }
      continue;
    }
    if (cur === null) throw new Error(`MISSING file: ${s.p}`);
    const n = cur.split(s.oldStr).length - 1;
    const done = s.gone !== null ? !cur.includes(s.gone) : cur.includes(s.newStr);
    if (done) log.push(`skip      ${s.p} (already applied)`);
    else if (n === 1) { state.set(s.p, cur.split(s.oldStr).join(s.newStr)); log.push(`edit      ${s.p}`); }
    else throw new Error(`ANCHOR found ${n} times (expected 1) in ${s.p}: ${s.oldStr.slice(0, 70)}`);
  }
  if (!DRY) for (const [p, c] of state) { fs.mkdirSync(path.dirname(abs(p)), { recursive: true }); fs.writeFileSync(abs(p), c); }
  console.log(log.join('\n'));
  console.log(DRY ? 'DRY RUN: nothing written' : `OK: ${state.size} file(s) written`);
}
try { run(); apply(); } catch (e) { console.error('PATCH FAILED, nothing written:', e.message); process.exit(1); }

// ---- write only this part below ----
function run() {
  replace('dashboard/tests/layout_ui.test.tsx', "expect(frame.className).not.toMatch(/\\bh-dvh\\b/);", "expect(frame.className).not.toMatch(/(^|\\s)h-dvh(\\s|$)/);");
}
