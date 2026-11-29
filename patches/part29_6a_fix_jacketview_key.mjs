// patches/part29_6a_fix_jacketview_key.mjs  (run from repo root: node patches/part29_6a_fix_jacketview_key.mjs [--dry])
// Fixes part29_6: with a custom grid, the grid and the readings both had key=node id as siblings, so React did not remount the failed grid
// when another responder was picked (tests/jacket.test.tsx "a failure on one responder does not hide the grid of the next one").
// The key now sits on one wrapping Fragment. Edits JacketView.tsx only.
import fs from 'node:fs';
const f = 'dashboard/src/components/JacketView.tsx';
let t = fs.readFileSync(f, 'utf8');
const a1 = "import { Component, type ComponentType, type ReactNode } from 'react';", b1 = "import { Component, Fragment, type ComponentType, type ReactNode } from 'react';";
const a2 = "return <><Boundary key={props.node.node_id}><Grid {...props} /></Boundary>{children}</>;", b2 = "return <Fragment key={props.node.node_id}><Boundary><Grid {...props} /></Boundary>{children}</Fragment>;";
if (t.includes(b2)) { console.log('skip      ' + f + ' (already applied)'); process.exit(0); }
if (t.split(a1).length !== 2 || t.split(a2).length !== 2) { console.error('PATCH FAILED, nothing written: anchor not found in ' + f + ' (is part29_6 applied?)'); process.exit(1); }
t = t.replace(a1, b1).replace(a2, b2);
if (process.argv.includes('--dry')) console.log('DRY RUN: would edit ' + f); else { fs.writeFileSync(f, t); console.log('edit      ' + f + '\nOK: 1 file(s) written'); }
