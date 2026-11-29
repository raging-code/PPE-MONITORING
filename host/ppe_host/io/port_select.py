"""io/port_select.py: serial_port "auto" (design 1, Rev 3.43; ADR 0047 follow-up).
"auto" picks the base station by USB vendor and product ID: the USB-serial bridge chips of the ESP32 DevKits (CP210x, CH340, FTDI, Espressif native USB).
Exactly one match is used. None or several is a missing port and the host does not guess: PortNotUnique is an OSError, so SerialReader reports SERIAL_LOST once per outage
and tries again every serial_retry_s, and the candidates are logged (once per change, not once per retry). A fixed name such as COM4 passes through unchanged.
The resolver runs on every (re)open, so unplugging the base and plugging it into another socket (a new COM number) is found again without a restart.
Nothing here opens a port: the system's port list is only read, so no DTR or RTS pulse reaches an ESP32."""
import logging

log = logging.getLogger(__name__)

BASE_USB_IDS = frozenset({
    (0x10C4, 0xEA60),    # Silicon Labs CP210x (CP2102 DevKits)
    (0x1A86, 0x7523),    # WCH CH340
    (0x1A86, 0x55D4),    # WCH CH9102 (newer DevKits)
    (0x0403, 0x6001),    # FTDI FT232R
    (0x0403, 0x6015),    # FTDI FT231X
    (0x303A, 0x1001),    # Espressif native USB serial/JTAG
})

class PortNotUnique(OSError):
    """serial_port is auto and the system lists no matching device, or more than one."""

def list_usb_ports():
    """[(device, vid, pid, description)] from pyserial; vid and pid are None for a port that is not USB. ImportError means pyserial is missing."""
    from serial.tools import list_ports
    return [(p.device, p.vid, p.pid, p.description or '') for p in list_ports.comports()]

def candidates(ports):
    return [p for p in ports if (p[1], p[2]) in BASE_USB_IDS]

class PortResolver:
    """Callable: the device name to open now. Raises PortNotUnique for auto with no match or several matches."""
    def __init__(self, configured, list_ports_fn=list_usb_ports):
        self.configured, self._list, self._last = configured, list_ports_fn, None
    def _note(self, key, level, msg, *args):
        if key != self._last: self._last = key; log.log(level, msg, *args)
    def __call__(self):
        if self.configured.lower() != 'auto': return self.configured
        try: ports = list(self._list())
        except Exception as e:
            self._note(('err', type(e).__name__), logging.WARNING, 'serial_port auto: cannot list the serial ports (%s)', type(e).__name__)
            raise PortNotUnique('cannot list serial ports: %s' % type(e).__name__) from None
        c = candidates(ports)
        names = tuple(p[0] for p in c)
        if len(c) == 1:
            self._note(names, logging.INFO, 'serial_port auto: using %s (USB %04X:%04X, %s)', c[0][0], c[0][1], c[0][2], c[0][3])
            return c[0][0]
        if not c:
            self._note(names, logging.WARNING, 'serial_port auto: no ESP32 USB-serial device found (ports present: %s)', ', '.join(p[0] for p in ports) or 'none')
            raise PortNotUnique('auto found no ESP32 USB-serial device')
        self._note(names, logging.WARNING, 'serial_port auto: several matching devices (%s); not guessing. Unplug the others or set serial_port in config/settings.local.json',
                   ', '.join('%s (%04X:%04X)' % (p[0], p[1], p[2]) for p in c))
        raise PortNotUnique('auto found several matching devices: %s' % ', '.join(names))
