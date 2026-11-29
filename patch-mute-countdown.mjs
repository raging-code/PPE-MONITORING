// patch-mute-countdown.mjs
// Fixes the Mute countdown showing "15:01 left" for up to a second right after pressing Mute (and the flaky test tests/mute_ui.test.tsx that waits for 15:00).
// Cause: MuteControl read the clock when `muted` turned true, but the host's end time arrives a few ms later, so end - now was slightly more than 15 minutes
// until the next 1 s tick. Fix: read the clock again whenever the end time changes (dashboard/src/components/AudioBar.tsx, one line).
// Usage (repo root):  node patch-mute-countdown.mjs --check   |   node patch-mute-countdown.mjs      Safe to run twice. Backup: .patch-backups/mute-countdown/
import fs from 'node:fs';
import path from 'node:path';
const CHECK = process.argv.includes('--check');
const root = ['.', '..'].find((r) => fs.existsSync(path.join(r, 'dashboard', 'src', 'components', 'AudioBar.tsx')));
if (root === undefined) { console.error('✖ Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const rel = 'dashboard/src/components/AudioBar.tsx', file = path.join(root, rel);
const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n'), s = raw.replace(/\r\n/g, '\n');
const OLD = `return () => clearInterval(h); }, [muted]);`, NEW = `return () => clearInterval(h); }, [muted, endsAt]);`;
if (s.includes(NEW)) { console.log(`= ${rel}: already patched`); process.exit(0); }
if (s.split(OLD).length !== 2) { console.error(`✖ ${rel}: the MuteControl effect is not what this patch expects. Nothing was written.`); process.exit(1); }
console.log(`✓ ${rel}: will change`);
if (CHECK) process.exit(0);
const bak = path.join(root, '.patch-backups', 'mute-countdown', rel); fs.mkdirSync(path.dirname(bak), { recursive: true }); if (!fs.existsSync(bak)) fs.writeFileSync(bak, raw);
const out = s.replace(OLD, NEW); fs.writeFileSync(file, crlf ? out.replace(/\n/g, '\r\n') : out);
console.log('✓ written. Next: cd dashboard && npx vitest run && npm run build');
