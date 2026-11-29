"""services/doctor.py (P24-5b, ADR 0047): `python -m ppe_host.cli doctor`, the pre-shift check of design 1 (Release bundle and doctor, Rev 3.43).
One line per check, PASS, WARN, FAIL or SKIP: release version, host ABI, settings, base serial device, sound files, audio device, free disk, port, prebuilt dashboard, secrets.json, database quick_check, operator PINs, base ABI, lockfile.
It changes nothing: the database is opened read-only, the serial port is only looked up in the list of the system (never opened, so no DTR or RTS pulse reaches the ESP32), the port is only connected to, and the only
sound is the 100 ms silent probe WAV. Everything that touches the machine is a parameter of run_checks(), so the tests need no serial device, sound card or open port."""
import json, socket, sqlite3, sys
from pathlib import Path
from ..settings import REPO_ROOT, SettingsError, constants_hash, load_settings
from .. import abi as host_abi
from . import abi_check
from ..io.audio_watchdog import SOUNDS_DIR, check_sounds
from ..io.health import disk_free_gb

PASS, WARN, FAIL, SKIP = 'PASS', 'WARN', 'FAIL', 'SKIP'

def default_comports():
    from serial.tools import list_ports                  # pyserial is a runtime dependency; ImportError is reported as a FAIL
    return [p.device for p in list_ports.comports()]

def default_listening(host, port):
    """True when something accepts a connection on host:port. A connect, not a bind: it never takes the port and means the same on Windows and Linux."""
    try:
        with socket.create_connection((host, port), timeout=0.5): return True
    except OSError: return False

def default_backend():
    from ..io.audio_watchdog import WinsoundBackend
    return WinsoundBackend()

def _ro(db):
    """A connection that changes nothing. A read-only connection to a WAL database would still create the -wal and -shm files, so while neither exists (no host has the database open) the file is opened immutable:
    no locks and no side files. While one exists the host is running or stopped without closing, and the normal read-only connection reads through the WAL and creates nothing new."""
    p = Path(db).resolve(); open_elsewhere = any(Path(str(p) + s).exists() for s in ('-wal', '-shm'))
    return sqlite3.connect(p.as_uri() + ('?mode=ro' if open_elsewhere else '?mode=ro&immutable=1'), uri=True)

def check_release(root):
    for p in (Path(root) / 'build_manifest.json', Path(root) / 'dist' / 'build_manifest.json'):
        if p.exists(): break
    else: return FAIL, 'release version', 'build_manifest.json not found (a release folder has it; in the repository run just build)'
    try: m = json.loads(p.read_text('utf8'))
    except (OSError, ValueError): return FAIL, 'release version', '%s is not readable JSON' % p.name
    if not isinstance(m, dict) or not m.get('rev_tag'): return FAIL, 'release version', '%s has no rev_tag' % p.name
    try: here = constants_hash(Path(root) / 'shared' / 'constants.json')
    except SettingsError as e: return FAIL, 'release version', str(e)
    if m.get('constants_sha256') != here: return FAIL, 'release version', '%s: constants.json does not match this folder (built from another version)' % m['rev_tag']
    return PASS, 'release version', '%s, commit %s' % (m['rev_tag'], str(m.get('git_commit') or 'unknown')[:12])

def check_serial_auto(usb_ports):
    """serial_port auto: exactly one ESP32 USB-serial device (io/port_select.py). Only the system's list is read; nothing is opened."""
    from ..io.port_select import candidates, list_usb_ports
    try: ports = list((usb_ports or list_usb_ports)())
    except ImportError: return FAIL, 'base serial device', 'pyserial is not installed'
    except Exception as e: return FAIL, 'base serial device', 'cannot list serial ports: %s' % type(e).__name__
    c = candidates(ports)
    if len(c) == 1: return PASS, 'base serial device', 'auto: %s (USB %04X:%04X)' % (c[0][0], c[0][1], c[0][2])
    if not c: return FAIL, 'base serial device', 'auto found no ESP32 USB-serial device (present: %s): plug the base in, or set serial_port in config/settings.local.json' % (', '.join(p[0] for p in ports) or 'none')
    return FAIL, 'base serial device', 'auto found %d matching devices (%s): unplug the others, or set serial_port in config/settings.local.json' % (len(c), ', '.join(p[0] for p in c))

def check_serial(s, comports, usb_ports=None):
    port = s['serial_port']
    if port.lower() == 'auto': return check_serial_auto(usb_ports)
    try: ports = list(comports())
    except ImportError: return FAIL, 'base serial device', 'pyserial is not installed'
    except Exception as e: return FAIL, 'base serial device', 'cannot list serial ports: %s' % type(e).__name__
    if any(p.lower() == port.lower() for p in ports): return PASS, 'base serial device', '%s is present' % port
    return FAIL, 'base serial device', '%s not found (present: %s)' % (port, ', '.join(ports) or 'none')

def check_sound_files(sounds_dir):
    bad = check_sounds(sounds_dir)
    return (FAIL, 'sound files', '; '.join('%s %s' % b for b in bad[:4]) + (' ...' if len(bad) > 4 else '')) if bad else (PASS, 'sound files', 'every file matches manifest.json')

def check_audio_device(sounds_dir, backend, platform):
    if platform != 'win32': return SKIP, 'audio device', 'the host alarm plays through winsound, which is Windows only'
    try: backend.play(Path(sounds_dir) / 'probe.wav', wait=True)
    except RuntimeError as e: return FAIL, 'audio device', 'the silent probe did not play: %s' % e
    except Exception as e: return FAIL, 'audio device', 'the silent probe failed: %s' % type(e).__name__
    return PASS, 'audio device', 'the 100 ms silent probe played'

def check_disk(s):
    p = s.path('db_path').parent
    while not p.exists() and p != p.parent: p = p.parent
    free, need = disk_free_gb(p), s['host_disk_min_gb']
    if free is None: return FAIL, 'free disk', 'cannot read the free space of %s' % p
    return (PASS if free >= need else FAIL), 'free disk', '%.1f GB free on %s (minimum %s GB)' % (free, p, need)

def check_port(s, host_alive, listening):
    host, port = s['bind_host'], s['bind_port']; busy = listening(host, port)
    if host_alive: return (PASS, 'port %d' % port, 'held by the running host') if busy else (FAIL, 'port %d' % port, 'the lockfile says the host runs, but nothing listens on %s:%d' % (host, port))
    return (FAIL, 'port %d' % port, 'in use by another program (the host is not running)') if busy else (PASS, 'port %d' % port, 'free')

def check_dashboard(root):
    p = Path(root) / 'dashboard' / 'dist' / 'index.html'
    return (PASS, 'prebuilt dashboard', str(p)) if p.is_file() else (FAIL, 'prebuilt dashboard', '%s not found (run just build, then package)' % p)

def operators_exist(db):
    try:
        c = _ro(db)
        try: return c.execute('SELECT COUNT(*) FROM operators').fetchone()[0] > 0
        finally: c.close()
    except sqlite3.Error: return False

def check_secrets(s, db):
    if not s.secrets_path.exists(): return FAIL, 'secrets.json', '%s is missing: the host never runs without the CMAC key' % s.secrets_path
    try: s.cmac_key()
    except SettingsError as e: return FAIL, 'secrets.json', str(e)
    try: s.server_salt()
    except SettingsError:
        if operators_exist(db): return FAIL, 'secrets.json', 'operators exist but server_salt is missing or invalid (the host exits with code 2)'
        return PASS, 'secrets.json', 'cmac_key is valid; no server_salt yet (create-operator makes it)'
    return PASS, 'secrets.json', 'cmac_key and server_salt are valid'

def check_database(db):
    if not Path(db).exists(): return PASS, 'database quick_check', 'no database yet (the first start creates it)'
    try:
        c = _ro(db)
        try: res = [r[0] for r in c.execute('PRAGMA quick_check')]
        finally: c.close()
    except sqlite3.Error as e: return FAIL, 'database quick_check', '%s: %s' % (type(e).__name__, e)
    return (PASS, 'database quick_check', 'ok') if res == ['ok'] else (FAIL, 'database quick_check', '; '.join(res[:3]))

def check_host_abi(root):
    """P24-5h (ADR 0053): host/ppe_host/abi.py against shared/abi.json of this folder, the check the host makes at start-up (ADR 0049). A difference here is exit 2 at the start, so it is found before the shift."""
    try: bad = abi_check.mismatches(Path(root) / 'shared' / 'abi.json')
    except abi_check.AbiError as e: return FAIL, 'host ABI', '%s (the host would not start: exit 2)' % e
    if bad: return FAIL, 'host ABI', 'abi.py differs from abi.json: %s%s (the host would not start: exit 2; use one build)' % (', '.join(bad[:3]), ' ...' if len(bad) > 3 else '')
    return PASS, 'host ABI', 'abi.py matches abi.json (beacon abi %d)' % host_abi.BEACON_ABI_VER

def check_operator_pins(db):
    """P28-6 (ADR 0056): which active operators have no PIN (P28-7: a WARN, so the summary line counts it). Never a FAIL: the operator token stays the admin and break-glass login, so an operator who signs in with the token only is allowed.
    The row names the operators without a PIN so the administrator can run `cli set-pin --operator-id N` before the shift. SKIP without a database, without an active operator, or with a database that is not at migration 0003 yet."""
    name = 'operator PINs'
    if not Path(db).exists(): return SKIP, name, 'no database yet'
    try:
        c = _ro(db)
        try: ops = c.execute('SELECT operator_id, display_name, pin_hash IS NOT NULL FROM operators WHERE active = 1 ORDER BY operator_id').fetchall()
        finally: c.close()
    except sqlite3.OperationalError as e:
        if 'pin_hash' in str(e): return SKIP, name, 'the database is not at migration 0003 yet (the next start migrates it)'
        return SKIP, name, 'cannot read the operators (OperationalError)'
    except sqlite3.Error as e: return SKIP, name, 'cannot read the operators (%s)' % type(e).__name__
    if not ops: return SKIP, name, 'no active operator yet'
    missing = ['%s (id %d)' % (n, i) for i, n, has in ops if not has]
    if not missing: return PASS, name, '%d active operator(s), every one has a PIN' % len(ops)
    return WARN, name, 'no PIN for %d of %d active operator(s): %s%s; they sign in with the token only (cli set-pin --operator-id N gives a PIN)' % (len(missing), len(ops), ', '.join(missing[:4]), ' ...' if len(missing) > 4 else '')

def check_base_abi(db):
    """P24-5h (ADR 0053): the last thing the base reported about its ABI. doctor never opens the serial port, so it reads the database: the newest ABI_MISMATCH or ABI_OK row of the newest session.
    ABI_MISMATCH last is a FAIL. A match is not logged (the first agreeing heartbeat is silent, ADR 0050), so no row means no mismatch recorded, not proof that the base reports an ABI."""
    name = 'base ABI'
    if not Path(db).exists(): return SKIP, name, 'no database yet'
    try:
        c = _ro(db)
        try:
            sid = c.execute('SELECT MAX(session_id) FROM sessions').fetchone()[0]
            if sid is None: return SKIP, name, 'no session yet'
            row = c.execute("SELECT kind, detail FROM system_events WHERE session_id = ? AND kind IN ('ABI_MISMATCH', 'ABI_OK') ORDER BY event_seq DESC LIMIT 1", (sid,)).fetchone()
        finally: c.close()
    except sqlite3.Error as e: return SKIP, name, 'cannot read the session log (%s)' % type(e).__name__
    if row and row[0] == 'ABI_MISMATCH': return FAIL, name, 'session %d: %s; update the base firmware (this line clears after a session without a mismatch)' % (sid, row[1] or 'the base reports another ABI')
    return PASS, name, 'session %d: no ABI mismatch recorded' % sid

def check_lockfile(lock, read, alive):
    h = read(lock)
    if not Path(lock).exists(): return PASS, 'lockfile', 'none (the host is not running)'
    if h is not None and alive(lock): return PASS, 'lockfile', 'the host is running (PID %d)' % h[0]
    return PASS, 'lockfile', 'stale (%s): the next start replaces it' % ('PID %d is gone' % h[0] if h else 'unreadable')

def run_checks(home=None, db=None, root=REPO_ROOT, sounds_dir=SOUNDS_DIR, comports=default_comports, listening=default_listening, backend=None, platform=None, usb_ports=None):
    """[(status, name, detail)] in a fixed order. A settings problem is one FAIL and the checks that need settings are SKIP."""
    from ..main import LOCK_NAME, Lockfile                # imported here: main imports cli, and cli imports this module when the command runs
    rows = [check_release(root), check_host_abi(root)]
    try: s = load_settings(home)
    except SettingsError as e:
        rows.append((FAIL, 'settings', str(e)))
        rows += [(SKIP, n, 'needs readable settings') for n in ('base serial device', 'free disk', 'port', 'secrets.json', 'database quick_check', 'operator PINs', 'base ABI', 'lockfile')]
        rows.insert(3, check_sound_files(sounds_dir)); rows.insert(4, check_audio_device(sounds_dir, backend or default_backend(), platform or sys.platform)); rows.append(check_dashboard(root)); return rows
    dbp = Path(db) if db else s.path('db_path'); lock = s.home / LOCK_NAME; alive = Lockfile.holder_alive(lock)
    rows += [(PASS, 'settings', 'loaded from %s' % s.home), check_serial(s, comports, usb_ports), check_sound_files(sounds_dir), check_audio_device(sounds_dir, backend or default_backend(), platform or sys.platform), check_disk(s),
             check_port(s, alive, listening), check_dashboard(root), check_secrets(s, dbp), check_database(dbp), check_operator_pins(dbp), check_base_abi(dbp), check_lockfile(lock, Lockfile.read, Lockfile.holder_alive)]
    return rows

def format_rows(rows):
    lines = ['doctor: %-4s %s: %s' % r for r in rows]
    n = {k: sum(1 for r in rows if r[0] == k) for k in (PASS, WARN, FAIL, SKIP)}
    lines.append('doctor: %d passed, %d failed, %d skipped' % (n[PASS], n[FAIL], n[SKIP]) + (', %d warned' % n[WARN] if n[WARN] else ''))      # a WARN never fails the run; the word appears only when something warned
    return lines, n[FAIL] == 0
