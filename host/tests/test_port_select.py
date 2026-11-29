"""ADR 0047 follow-up: serial_port "auto" (design 1, Rev 3.43). One matching ESP32 USB-serial device is used; none or several is a missing port, never a guess.
No serial device is needed: the port list is a parameter."""
import logging, threading, time
import pytest
from fakeport import FakePort, hb_line
from ppe_host.io.port_select import PortNotUnique, PortResolver, candidates
from ppe_host.io.serial_reader import SerialReader

CP210X = ('COM7', 0x10C4, 0xEA60, 'Silicon Labs CP210x')
CH340 = ('COM5', 0x1A86, 0x7523, 'USB-SERIAL CH340')
BLUETOOTH = ('COM1', None, None, 'Standard Serial over Bluetooth link')
ARDUINO = ('COM9', 0x2341, 0x0043, 'Arduino Uno')

def test_a_fixed_name_passes_through_and_the_port_list_is_never_read():
    def boom(): raise AssertionError('the list was read')
    assert PortResolver('COM4', boom)() == 'COM4'

def test_auto_picks_the_one_esp32_bridge_and_ignores_other_ports():
    assert PortResolver('auto', lambda: [BLUETOOTH, ARDUINO, CP210X])() == 'COM7'
    assert PortResolver('AUTO', lambda: [CH340])() == 'COM5'
    assert candidates([BLUETOOTH, ARDUINO]) == []

def test_auto_with_none_or_several_matches_is_a_missing_port_never_a_guess():
    with pytest.raises(PortNotUnique, match='no ESP32'): PortResolver('auto', lambda: [BLUETOOTH, ARDUINO])()
    with pytest.raises(PortNotUnique, match='several') as e: PortResolver('auto', lambda: [CP210X, CH340])()
    assert 'COM5' in str(e.value) and 'COM7' in str(e.value)
    assert issubclass(PortNotUnique, OSError)          # SerialReader treats an open failure as SERIAL_LOST and retries

def test_a_port_list_that_cannot_be_read_is_a_missing_port():
    def bad(): raise RuntimeError('x')
    with pytest.raises(PortNotUnique, match='cannot list'): PortResolver('auto', bad)()

def test_the_candidates_are_logged_once_per_change_not_once_per_retry(caplog):
    ports = []
    r = PortResolver('auto', lambda: list(ports))
    with caplog.at_level(logging.INFO, logger='ppe_host.io.port_select'):
        for _ in range(3):
            with pytest.raises(PortNotUnique): r()
        assert len(caplog.records) == 1 and 'no ESP32' in caplog.text
        ports.append(CP210X); r(); r()
        assert len(caplog.records) == 2 and 'using COM7' in caplog.records[1].getMessage()

def test_unplugging_and_replugging_on_another_socket_is_found_again():
    ports = [CP210X]
    r = PortResolver('auto', lambda: list(ports))
    assert r() == 'COM7'
    ports[:] = []
    with pytest.raises(PortNotUnique): r()
    ports[:] = [('COM12', 0x10C4, 0xEA60, 'Silicon Labs CP210x')]
    assert r() == 'COM12'

def test_the_reader_reports_lost_once_while_no_base_is_plugged_in_and_back_when_one_appears():
    ports, events, items, got = [], [], [], threading.Event()
    res = PortResolver('auto', lambda: list(ports))
    port = FakePort([hb_line()])
    rd = SerialReader(lambda: (res(), port)[1], lambda k, p: (items.append(k), got.set()), lambda e, d: events.append((e, d)), retry_s=0.01).start()
    try:
        time.sleep(0.2)
        assert events == [('SERIAL_LOST', 'open')]         # once per outage, however many retries
        ports.append(CP210X)
        assert got.wait(3)
        assert events == [('SERIAL_LOST', 'open'), ('SERIAL_BACK', None)] and items[0] == 'hb'
    finally: rd.stop()
