// patch-simulation-alert-panel-fix.mjs
// Fixes the one failing test after patch-simulation-alert-panel.mjs:
//   tests/layout_ui.test.tsx > "every button on the full screen is at least 44 px high (min-h-11)"
// The SIM button was 56 px high but did not carry the min-h-11 class that the test (and the project rule) looks for.
// Safe to run more than once. Run from the repository root: node patch-simulation-alert-panel-fix.mjs

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const rel = 'dashboard/src/components/SimPanel.tsx';
const full = join(process.cwd(), rel);
if (!existsSync(full)) { console.error(`[error] ${rel} not found. Run from the repository root, after patch-simulation-alert-panel.mjs.`); process.exit(1); }

const find = 'className="relative flex size-14 cursor-grab';
const replace = 'className="relative flex size-14 min-h-11 cursor-grab';
let text = readFileSync(full, 'utf8');
if (text.includes(replace)) { console.log(`[ok] ${rel}: already fixed`); process.exit(0); }
if (!text.includes(find)) { console.error(`[warn] ${rel}: could not find the SIM button class. The file may have changed.`); process.exit(1); }

const backup = join(process.cwd(), '.patch-backups', 'simulation-alert-panel-fix', rel);
mkdirSync(dirname(backup), { recursive: true });
copyFileSync(full, backup);
writeFileSync(full, text.replace(find, replace), 'utf8');
console.log(`[patch] ${rel}: SIM button now has min-h-11`);
console.log('Next: cd dashboard && npm test');
