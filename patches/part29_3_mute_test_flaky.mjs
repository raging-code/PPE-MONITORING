// patches/part29_3_mute_test_flaky.mjs  (run from repo root: node patches/part29_3_mute_test_flaky.mjs [--dry])
// Test-only fix: mute_ui waited for exactly "15:00 left", but the countdown ticks once a second, so on a slower run it already reads "14:59".
// The test now accepts either. No source file changes.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const plan = [];
const abs = (p) => path.join(ROOT, p);
const replace = (p, oldStr, newStr, count = 1) => plan.push({ op: 'replace', p, oldStr, newStr, count });
const append = (p, text) => plan.push({ op: 'append', p, text });
function apply() {
  const state = new Map(), log = [];
  const get = (p) => state.has(p) ? state.get(p) : (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  for (const s of plan) {
    const cur = get(s.p);
    if (cur === null) throw new Error(`MISSING file: ${s.p}`);
    if (s.op === 'replace') {
      const n = cur.split(s.oldStr).length - 1;
      if (cur.includes(s.newStr)) log.push(`skip      ${s.p} (already applied)`);
      else if (n === s.count) { state.set(s.p, cur.split(s.oldStr).join(s.newStr)); log.push(`edit      ${s.p}`); }
      else throw new Error(`ANCHOR found ${n} times (expected ${s.count}) in ${s.p}: ${s.oldStr.slice(0, 70)}`);
    } else if (s.op === 'append') {
      if (cur.includes(s.text)) log.push(`skip      ${s.p} (already appended)`);
      else { state.set(s.p, cur + (cur.endsWith('\n') ? '' : '\n') + s.text); log.push(`append    ${s.p}`); }
    }
  }
  if (!DRY) for (const [p, c] of state) { fs.mkdirSync(path.dirname(abs(p)), { recursive: true }); fs.writeFileSync(abs(p), c); }
  console.log(log.join('\n'));
  console.log(DRY ? 'DRY RUN: nothing written' : `OK: ${state.size} file(s) written`);
}
try { run(); apply(); } catch (e) { console.error('PATCH FAILED, nothing written:', e.message); process.exit(1); }


// ---- write only this part below ----
function run() {
  replace('dashboard/tests/mute_ui.test.tsx', 'expect(screen.queryByText(/15:00 left/)).not.toBeNull()', 'expect(screen.queryByText(/(15:00|14:59) left/)).not.toBeNull()');
}
