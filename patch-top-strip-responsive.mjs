// patch-top-strip-responsive.mjs
// Fixes the top bar (Session name, Start monitoring, jacket picker, Mute, Sessions, Settings, End shift, Log out)
// looking cramped on laptop-width screens (roughly 1024-1440px wide).
//
// What was wrong: every control sat in one `flex flex-wrap` row. flex-wrap only moves an item down once the row
// truly runs out of space, so right up until that point everything gets squeezed together with no breathing room
// (see the screenshot: Start monitoring / Nobody / Confirm who wears / Alarms muted / Sessions / Settings / End
// shift / Log out all jammed onto a single line).
//
// Fix: below the `lg` breakpoint (1024px), the session name/LIVE badge becomes its own row and the controls group
// becomes its own row underneath it, each wrapping independently with more vertical breathing room. At `lg` and
// above (laptops with more horizontal room, and desktops) it goes back to the original single-row layout.
// Also tidies the two inner groups (AudioBar's controls row, WearerConfirm's inline jacket picker) so that when
// THEY wrap, the gap and alignment still look intentional rather than squeezed.
//
// Safe to run more than once: each change is skipped if it's already applied.
// Run from the repository root: node patch-top-strip-responsive.mjs

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const BACKUP_DIR = join(ROOT, '.patch-backups', 'top-strip-responsive');

function patchFile(relPath, edits) {
  const fullPath = join(ROOT, relPath);
  if (!existsSync(fullPath)) {
    console.error(`[skip] ${relPath}: file not found (run this from the repository root)`);
    return;
  }
  let text = readFileSync(fullPath, 'utf8');
  let changedAny = false;
  let backedUp = false;

  for (const { description, find, replace } of edits) {
    if (!text.includes(find)) {
      if (text.includes(replace)) {
        console.log(`[ok] ${relPath}: already patched (${description})`);
      } else {
        console.error(`[warn] ${relPath}: could not find the text for "${description}". The file may have changed; skipping this edit.`);
      }
      continue;
    }
    if (!backedUp) {
      const backupPath = join(BACKUP_DIR, relPath);
      mkdirSync(dirname(backupPath), { recursive: true });
      copyFileSync(fullPath, backupPath);
      backedUp = true;
      console.log(`[backup] ${relPath} -> ${join('.patch-backups', 'top-strip-responsive', relPath)}`);
    }
    text = text.replace(find, replace);
    changedAny = true;
    console.log(`[patch] ${relPath}: ${description}`);
  }

  if (changedAny) writeFileSync(fullPath, text, 'utf8');
}

// ---------------------------------------------------------------------------
// 1. TopStrip.tsx: split the single row into a session row + a controls row
//    below lg, back to one row at lg and up.
// ---------------------------------------------------------------------------
patchFile('dashboard/src/components/TopStrip.tsx', [
  {
    description: 'stack the session info and the controls group on their own rows below lg (1024px)',
    find: `      <nav aria-label="Session" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2">
        <span className="flex items-center gap-3">`,
    replace: `      <nav aria-label="Session" className="flex flex-col gap-y-2 px-5 py-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4">
        <span className="flex items-center gap-3">`,
  },
  {
    description: 'let the controls group wrap onto its own row with its own spacing below lg',
    find: `        <span className="ml-auto flex flex-wrap items-center justify-end gap-2">`,
    replace: `        <span className="flex flex-wrap items-center gap-2 lg:ml-auto lg:justify-end">`,
  },
]);

// ---------------------------------------------------------------------------
// 2. AudioBar.tsx: the "Start monitoring" + jacket-check controls group,
//    the first thing in the controls row. Give it room to wrap on its own.
// ---------------------------------------------------------------------------
patchFile('dashboard/src/components/AudioBar.tsx', [
  {
    description: 'add a touch more row gap to the controls group so a wrapped jacket picker does not look squeezed against Start monitoring',
    find: `  if (part === 'controls') return <div role="group" aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center justify-end gap-2 text-lg text-fg">{state}</div>;`,
    replace: `  if (part === 'controls') return <div role="group" aria-label="Sound and screen" data-testid="audio-bar" className="flex flex-wrap items-center gap-x-2 gap-y-2.5 text-lg text-fg lg:justify-end">{state}</div>;`,
  },
]);

// ---------------------------------------------------------------------------
// 3. WearerConfirm.tsx: the inline "Nobody" dropdown(s) + Confirm button,
//    shown before Start monitoring is first pressed. A touch more gap and
//    padding so it doesn't read as one solid cramped strip.
// ---------------------------------------------------------------------------
patchFile('dashboard/src/components/WearerConfirm.tsx', [
  {
    description: 'give the inline jacket-picker group a little more breathing room',
    find: `      <div role="group" aria-label="Who wears the jackets today" className="enter flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-0.5">`,
    replace: `      <div role="group" aria-label="Who wears the jackets today" className="enter flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface px-3 py-1.5">`,
  },
]);

console.log('\nDone. Rebuild the dashboard to see the change: cd dashboard && npm run build (or npm run dev for hot reload).');
