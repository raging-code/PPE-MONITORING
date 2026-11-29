// patch-serial-auto.mjs
// Makes serial_port "auto" work: plug the base station into the laptop by USB and the host finds it by its USB chip and connects, with no COM number to set.
//  1. NEW host/ppe_host/io/port_select.py: picks the one ESP32 USB-serial device (CP210x, CH340, CH9102, FTDI, Espressif native USB). None or several matches is a missing port (SERIAL_LOST, retry every
//     second, candidates logged once per change), never a guess (design 1, Rev 3.43). It runs on every (re)open, so a replug on another socket (new COM number) is found again without a restart.
//  2. runtime.py: the SerialReader and the serial drain open the port through that resolver. A fixed name such as COM4 still works unchanged.
//  3. doctor.py: "base serial device" passes with "auto: COMx (USB vid:pid)" for one match and fails with a clear message for none or several. It still only reads the port list and never opens a port.
//  4. host/config/settings.json: serial_port default COM4 -> "auto".
//  5. Tests: NEW host/tests/test_port_select.py (7 tests), host/tests/test_doctor.py and test_gen_constants.py updated (auto now passes or fails on the device list; the default is auto). Docs: setup guide, second-PC checklist, ADR 0047.
//
// Usage: drop this file in the repo root (PPE-MONITORING-main/) and run:   node patch-serial-auto.mjs     (--check = report only, writes nothing)
// Safe to run twice. Nothing is written unless every edit matches. CRLF kept. Backups of changed files: <file>.bak-serialauto
// Then:  python -m pytest host/tests -q
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const ROOT = process.cwd();
if (!fs.existsSync(path.join(ROOT, 'host', 'ppe_host', 'runtime.py'))) {
  console.error('✖ Cannot find host/ppe_host/runtime.py. Run this from the repo root (the folder that contains host/).');
  process.exit(1);
}

const EDITS = {
 "host/ppe_host/runtime.py": [
  {
   "find": "from .io.serial_reader import SerialReader, open_serial\n",
   "replace": "from .io.port_select import PortResolver\nfrom .io.serial_reader import SerialReader, open_serial\n"
  },
  {
   "find": "        port = open_port or (lambda: open_serial(s['serial_port'], write_timeout_s=s['serial_write_timeout_ms'] / 1000.0))\n",
   "replace": "        resolve = PortResolver(s['serial_port'])          # \"auto\" finds the one ESP32 USB-serial device on every (re)open (io/port_select.py); a fixed name such as COM4 passes through\n        port = open_port or (lambda: open_serial(resolve(), write_timeout_s=s['serial_write_timeout_ms'] / 1000.0))\n"
  }
 ],
 "host/ppe_host/services/doctor.py": [
  {
   "find": "def check_serial(s, comports):\n    port = s['serial_port']\n    if port == 'auto': return FAIL, 'base serial device', 'serial_port is \"auto\", which is not built yet: set the COM port in config/settings.local.json'\n",
   "replace": "def check_serial_auto(usb_ports):\n    \"\"\"serial_port auto: exactly one ESP32 USB-serial device (io/port_select.py). Only the system's list is read; nothing is opened.\"\"\"\n    from ..io.port_select import candidates, list_usb_ports\n    try: ports = list((usb_ports or list_usb_ports)())\n    except ImportError: return FAIL, 'base serial device', 'pyserial is not installed'\n    except Exception as e: return FAIL, 'base serial device', 'cannot list serial ports: %s' % type(e).__name__\n    c = candidates(ports)\n    if len(c) == 1: return PASS, 'base serial device', 'auto: %s (USB %04X:%04X)' % (c[0][0], c[0][1], c[0][2])\n    if not c: return FAIL, 'base serial device', 'auto found no ESP32 USB-serial device (present: %s): plug the base in, or set serial_port in config/settings.local.json' % (', '.join(p[0] for p in ports) or 'none')\n    return FAIL, 'base serial device', 'auto found %d matching devices (%s): unplug the others, or set serial_port in config/settings.local.json' % (len(c), ', '.join(p[0] for p in c))\n\ndef check_serial(s, comports, usb_ports=None):\n    port = s['serial_port']\n    if port.lower() == 'auto': return check_serial_auto(usb_ports)\n"
  },
  {
   "find": "backend=None, platform=None):\n    \"\"\"[(status, name, detail)]",
   "replace": "backend=None, platform=None, usb_ports=None):\n    \"\"\"[(status, name, detail)]"
  },
  {
   "find": "check_serial(s, comports), check_sound_files(sounds_dir), check_audio_device",
   "replace": "check_serial(s, comports, usb_ports), check_sound_files(sounds_dir), check_audio_device"
  }
 ],
 "host/config/settings.json": [
  {
   "find": "\"serial_port\": \"COM4\",",
   "replace": "\"serial_port\": \"auto\","
  }
 ],
 "host/tests/test_gen_constants.py": [
  {
   "find": "    conn = {'serial_port': 'COM4', 'db_path'",
   "replace": "    conn = {'serial_port': 'auto', 'db_path'"
  }
 ],
 "host/tests/test_doctor.py": [
  {
   "find": "    args = dict(comports=lambda: ['COM3', 'COM4'], listening=lambda h, p: False, backend=FakeBackend(), platform='win32'); args.update(kw)",
   "replace": "    args = dict(comports=lambda: ['COM3', 'COM4'], usb_ports=lambda: [('COM4', 0x10C4, 0xEA60, 'CP210x')], listening=lambda h, p: False, backend=FakeBackend(), platform='win32'); args.update(kw)"
  },
  {
   "find": "def test_the_serial_check_looks_the_port_up_and_never_opens_it(tmp_path):\n    home, root = make(tmp_path)\n",
   "replace": "def test_the_serial_check_looks_the_port_up_and_never_opens_it(tmp_path):\n    home, root = make(tmp_path); (home / 'config' / 'settings.local.json').write_text(json.dumps({'serial_port': 'COM4'}))      # a fixed name; settings.json says auto\n"
  },
  {
   "find": "def test_serial_port_auto_is_a_fail_with_the_way_out(tmp_path):\n    home, root = make(tmp_path); (home / 'config' / 'settings.local.json').write_text(json.dumps({'serial_port': 'auto'}))\n    r = by(run(tmp_path, home, root), 'base serial device'); assert r[0] == 'FAIL' and 'settings.local.json' in r[2]\n",
   "replace": "def test_serial_port_auto_passes_with_exactly_one_esp32_bridge(tmp_path):\n    home, root = make(tmp_path)                      # settings.json says auto\n    r = by(run(tmp_path, home, root, usb_ports=lambda: [('COM1', None, None, 'Bluetooth'), ('COM7', 0x10C4, 0xEA60, 'CP210x')]), 'base serial device')\n    assert r[0] == 'PASS' and 'COM7' in r[2] and '10C4:EA60' in r[2]\n\ndef test_serial_port_auto_fails_with_none_or_several_and_says_what_to_do(tmp_path):\n    home, root = make(tmp_path)\n    r = by(run(tmp_path, home, root, usb_ports=lambda: [('COM1', None, None, 'Bluetooth')]), 'base serial device')\n    assert r[0] == 'FAIL' and 'no ESP32' in r[2] and 'COM1' in r[2] and 'settings.local.json' in r[2]\n    r = by(run(tmp_path, home, root, usb_ports=lambda: [('COM5', 0x1A86, 0x7523, 'CH340'), ('COM7', 0x10C4, 0xEA60, 'CP210x')]), 'base serial device')\n    assert r[0] == 'FAIL' and '2 matching' in r[2] and 'COM5' in r[2] and 'COM7' in r[2]\n    def no_pyserial(): raise ImportError('serial')\n    assert 'pyserial is not installed' in by(run(tmp_path, home, root, usb_ports=no_pyserial), 'base serial device')[2]\n"
  }
 ],
 "docs/PPE-MONITORING-new-computer-setup.md": [
  {
   "find": "- **Find the COM port:** Device Manager, then *Ports (COM & LPT)*. Put it in `host/config/settings.local.json` as `\"serial_port\": \"COMx\"`. The default in `settings.json` is `COM4`. `\"auto\"` does not work yet.",
   "replace": "- **COM port:** nothing to set. The default in `settings.json` is `\"serial_port\": \"auto\"`: plug the base in by USB and the host finds it by its USB chip (CP210x, CH340, CH9102, FTDI or Espressif native USB) each time it opens the port, also after you unplug and replug it. If a second ESP32 is plugged into the same PC, `auto` does not guess: `doctor` and the host log name both ports, so unplug the other one or put `\"serial_port\": \"COMx\"` in `host/config/settings.local.json` (Device Manager, *Ports (COM & LPT)*)."
  }
 ],
 "docs/second-pc-checklist.md": [
  {
   "find": "- [ ] Identify the correct serial port for the base on this PC (Windows Device Manager, or `python -c \"from serial.tools import list_ports; print([p.device for p in list_ports.comports()])\"` using the embedded Python) and set `serial_port` in `settings.local.json`. `serial_port: \"auto\"` is a `doctor` FAIL (not built yet, per ADR-tracked notes in `doctor.py`): it must be a real COM port name.",
   "replace": "- [ ] Plug the base in by USB. `serial_port` is `\"auto\"` by default and finds the one ESP32 USB-serial device; `doctor` shows the port it chose (`auto: COMx (USB ...)`). Only if `doctor` says several devices match (a second ESP32 is plugged in) or none (an unlisted USB chip), find the port in Device Manager (or `python -c \"from serial.tools import list_ports; print([(p.device, hex(p.vid or 0), hex(p.pid or 0)) for p in list_ports.comports()])\"` using the embedded Python) and set `serial_port` in `settings.local.json`."
  }
 ],
 "docs/adr/0047.md": [
  {
   "find": "`serial_port: \"auto\"` is a FAIL with the way out, because auto-detection (USB vendor and product ID, Rev 3.43) is **not built** (OPEN, below).",
   "replace": "`serial_port: \"auto\"` (the default) selects the device by USB vendor and product ID (Rev 3.43; `io/port_select.py`, also used by the host when it opens the port): PASS with exactly one match, FAIL with none or several (the design says never guess), and the list is only read, never opened."
  },
  {
   "find": "`serial_port: auto` itself; ",
   "replace": ""
  },
  {
   "find": "(1) `serial_port: auto` is a FAIL until a part builds it.",
   "replace": "(1) `serial_port: auto` is built (see Base serial device); the vendor and product ID list is in `io/port_select.py`."
  }
 ]
};

const NEWFILES = {
 "host/ppe_host/io/port_select.py": "\"\"\"io/port_select.py: serial_port \"auto\" (design 1, Rev 3.43; ADR 0047 follow-up).\n\"auto\" picks the base station by USB vendor and product ID: the USB-serial bridge chips of the ESP32 DevKits (CP210x, CH340, FTDI, Espressif native USB).\nExactly one match is used. None or several is a missing port and the host does not guess: PortNotUnique is an OSError, so SerialReader reports SERIAL_LOST once per outage\nand tries again every serial_retry_s, and the candidates are logged (once per change, not once per retry). A fixed name such as COM4 passes through unchanged.\nThe resolver runs on every (re)open, so unplugging the base and plugging it into another socket (a new COM number) is found again without a restart.\nNothing here opens a port: the system's port list is only read, so no DTR or RTS pulse reaches an ESP32.\"\"\"\nimport logging\n\nlog = logging.getLogger(__name__)\n\nBASE_USB_IDS = frozenset({\n    (0x10C4, 0xEA60),    # Silicon Labs CP210x (CP2102 DevKits)\n    (0x1A86, 0x7523),    # WCH CH340\n    (0x1A86, 0x55D4),    # WCH CH9102 (newer DevKits)\n    (0x0403, 0x6001),    # FTDI FT232R\n    (0x0403, 0x6015),    # FTDI FT231X\n    (0x303A, 0x1001),    # Espressif native USB serial/JTAG\n})\n\nclass PortNotUnique(OSError):\n    \"\"\"serial_port is auto and the system lists no matching device, or more than one.\"\"\"\n\ndef list_usb_ports():\n    \"\"\"[(device, vid, pid, description)] from pyserial; vid and pid are None for a port that is not USB. ImportError means pyserial is missing.\"\"\"\n    from serial.tools import list_ports\n    return [(p.device, p.vid, p.pid, p.description or '') for p in list_ports.comports()]\n\ndef candidates(ports):\n    return [p for p in ports if (p[1], p[2]) in BASE_USB_IDS]\n\nclass PortResolver:\n    \"\"\"Callable: the device name to open now. Raises PortNotUnique for auto with no match or several matches.\"\"\"\n    def __init__(self, configured, list_ports_fn=list_usb_ports):\n        self.configured, self._list, self._last = configured, list_ports_fn, None\n    def _note(self, key, level, msg, *args):\n        if key != self._last: self._last = key; log.log(level, msg, *args)\n    def __call__(self):\n        if self.configured.lower() != 'auto': return self.configured\n        try: ports = list(self._list())\n        except Exception as e:\n            self._note(('err', type(e).__name__), logging.WARNING, 'serial_port auto: cannot list the serial ports (%s)', type(e).__name__)\n            raise PortNotUnique('cannot list serial ports: %s' % type(e).__name__) from None\n        c = candidates(ports)\n        names = tuple(p[0] for p in c)\n        if len(c) == 1:\n            self._note(names, logging.INFO, 'serial_port auto: using %s (USB %04X:%04X, %s)', c[0][0], c[0][1], c[0][2], c[0][3])\n            return c[0][0]\n        if not c:\n            self._note(names, logging.WARNING, 'serial_port auto: no ESP32 USB-serial device found (ports present: %s)', ', '.join(p[0] for p in ports) or 'none')\n            raise PortNotUnique('auto found no ESP32 USB-serial device')\n        self._note(names, logging.WARNING, 'serial_port auto: several matching devices (%s); not guessing. Unplug the others or set serial_port in config/settings.local.json',\n                   ', '.join('%s (%04X:%04X)' % (p[0], p[1], p[2]) for p in c))\n        raise PortNotUnique('auto found several matching devices: %s' % ', '.join(names))\n",
 "host/tests/test_port_select.py": "\"\"\"ADR 0047 follow-up: serial_port \"auto\" (design 1, Rev 3.43). One matching ESP32 USB-serial device is used; none or several is a missing port, never a guess.\nNo serial device is needed: the port list is a parameter.\"\"\"\nimport logging, threading, time\nimport pytest\nfrom fakeport import FakePort, hb_line\nfrom ppe_host.io.port_select import PortNotUnique, PortResolver, candidates\nfrom ppe_host.io.serial_reader import SerialReader\n\nCP210X = ('COM7', 0x10C4, 0xEA60, 'Silicon Labs CP210x')\nCH340 = ('COM5', 0x1A86, 0x7523, 'USB-SERIAL CH340')\nBLUETOOTH = ('COM1', None, None, 'Standard Serial over Bluetooth link')\nARDUINO = ('COM9', 0x2341, 0x0043, 'Arduino Uno')\n\ndef test_a_fixed_name_passes_through_and_the_port_list_is_never_read():\n    def boom(): raise AssertionError('the list was read')\n    assert PortResolver('COM4', boom)() == 'COM4'\n\ndef test_auto_picks_the_one_esp32_bridge_and_ignores_other_ports():\n    assert PortResolver('auto', lambda: [BLUETOOTH, ARDUINO, CP210X])() == 'COM7'\n    assert PortResolver('AUTO', lambda: [CH340])() == 'COM5'\n    assert candidates([BLUETOOTH, ARDUINO]) == []\n\ndef test_auto_with_none_or_several_matches_is_a_missing_port_never_a_guess():\n    with pytest.raises(PortNotUnique, match='no ESP32'): PortResolver('auto', lambda: [BLUETOOTH, ARDUINO])()\n    with pytest.raises(PortNotUnique, match='several') as e: PortResolver('auto', lambda: [CP210X, CH340])()\n    assert 'COM5' in str(e.value) and 'COM7' in str(e.value)\n    assert issubclass(PortNotUnique, OSError)          # SerialReader treats an open failure as SERIAL_LOST and retries\n\ndef test_a_port_list_that_cannot_be_read_is_a_missing_port():\n    def bad(): raise RuntimeError('x')\n    with pytest.raises(PortNotUnique, match='cannot list'): PortResolver('auto', bad)()\n\ndef test_the_candidates_are_logged_once_per_change_not_once_per_retry(caplog):\n    ports = []\n    r = PortResolver('auto', lambda: list(ports))\n    with caplog.at_level(logging.INFO, logger='ppe_host.io.port_select'):\n        for _ in range(3):\n            with pytest.raises(PortNotUnique): r()\n        assert len(caplog.records) == 1 and 'no ESP32' in caplog.text\n        ports.append(CP210X); r(); r()\n        assert len(caplog.records) == 2 and 'using COM7' in caplog.records[1].getMessage()\n\ndef test_unplugging_and_replugging_on_another_socket_is_found_again():\n    ports = [CP210X]\n    r = PortResolver('auto', lambda: list(ports))\n    assert r() == 'COM7'\n    ports[:] = []\n    with pytest.raises(PortNotUnique): r()\n    ports[:] = [('COM12', 0x10C4, 0xEA60, 'Silicon Labs CP210x')]\n    assert r() == 'COM12'\n\ndef test_the_reader_reports_lost_once_while_no_base_is_plugged_in_and_back_when_one_appears():\n    ports, events, items, got = [], [], [], threading.Event()\n    res = PortResolver('auto', lambda: list(ports))\n    port = FakePort([hb_line()])\n    rd = SerialReader(lambda: (res(), port)[1], lambda k, p: (items.append(k), got.set()), lambda e, d: events.append((e, d)), retry_s=0.01).start()\n    try:\n        time.sleep(0.2)\n        assert events == [('SERIAL_LOST', 'open')]         # once per outage, however many retries\n        ports.append(CP210X)\n        assert got.wait(3)\n        assert events == [('SERIAL_LOST', 'open'), ('SERIAL_BACK', None)] and items[0] == 'hb'\n    finally: rd.stop()\n"
};

const read = (p) => fs.readFileSync(p, 'utf8');
const count = (s, sub) => (sub ? s.split(sub).length - 1 : 0);
const plan = [];
let bad = 0;

for (const [rel, edits] of Object.entries(EDITS)) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); bad++; continue; }
  let text = read(file);
  const crlf = text.includes('\r\n');
  const norm = (s) => (crlf ? s.replace(/\r?\n/g, '\r\n') : s);
  let changed = false, i = 0;
  for (const { find, replace } of edits) {
    i++;
    const f = norm(find), r = norm(replace);
    if (r ? count(text, r) >= 1 : count(text, f) === 0) { /* already applied */ }
    else if (count(text, f) === 1) { text = text.replace(f, () => r); changed = true; }
    else { console.error(`✖ ${rel}, edit ${i}: the text to replace was found ${count(text, f)} times (expected 1). The file differs from the one this patch was made for.`); bad++; }
  }
  plan.push({ rel, file, text, changed, kind: 'edit' });
}
for (const [rel, content] of Object.entries(NEWFILES)) {
  const file = path.join(ROOT, rel);
  const exists = fs.existsSync(file);
  const same = exists && read(file).replace(/\r\n/g, '\n') === content;
  plan.push({ rel, file, text: content, changed: !same, kind: exists ? 'update' : 'new' });
}
if (bad) { console.error(`\n✖ ${bad} problem(s). Nothing was written.`); process.exit(1); }

for (const p of plan) console.log(`${p.changed ? (CHECK ? 'would change' : 'changing    ') : 'already done'}  ${p.rel}${p.kind === 'new' && p.changed ? '  (new file)' : ''}`);
if (CHECK) { console.log('\n--check: nothing written.'); process.exit(0); }
for (const p of plan) {
  if (!p.changed) continue;
  if (fs.existsSync(p.file)) fs.copyFileSync(p.file, p.file + '.bak-serialauto');
  fs.mkdirSync(path.dirname(p.file), { recursive: true });
  fs.writeFileSync(p.file, p.text);
}
const n = plan.filter((p) => p.changed).length;
console.log(n ? `\n✔ ${n} file(s) written. Now run: python -m pytest host/tests -q` : '\n✔ Already applied. Nothing to do.');
