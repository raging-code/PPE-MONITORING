"""S7-12 (ADR 0082): Mute of the host alarm. The AudioThread goes quiet on mute, keeps its self-check, sounds again the moment the mute is lifted or ends after 15 minutes;
the Port and the two routes report and set it, and a change (not a repeat) writes one audit row. Run: python -m pytest host/tests/test_host_mute.py -q"""
from fastapi.testclient import TestClient
from ppe_host.api import api_rest as R
from ppe_host.host_port import HostPort
from ppe_host.io import audio_watchdog as aw
from test_audio_thread import make, run_for, item, DANGER, WARN

GOOD = {'Authorization': 'Bearer good-token'}

def test_mute_stops_a_sounding_siren_and_it_stays_quiet():
    t, clock, card, _ = make(); t.tick(); t.set_items([DANGER]); run_for(t, clock, 1_000); assert t.playing == 'siren'
    t.set_muted(True); run_for(t, clock, 5_000)
    assert t.playing is None and t.muted and ('stop' in [e[1] for e in card.log])
    n = len(card.starts()); run_for(t, clock, 60_000); assert len(card.starts()) == n          # no new alarm sound while muted

def test_unmute_brings_the_alarm_back_at_once():
    t, clock, card, _ = make(); t.tick(); t.set_items([DANGER]); t.set_muted(True); run_for(t, clock, 3_000); assert t.playing is None
    t.set_muted(False); run_for(t, clock, 100); assert t.playing == 'siren' and not t.muted and t.mute_left_s() == 0

def test_a_new_alarm_during_the_mute_is_silent_and_sounds_after_it():
    t, clock, card, _ = make(); t.tick(); t.set_muted(True); t.set_items([item('man_down', 'DANGER')]); run_for(t, clock, 2_000)
    assert card.starts() == []; t.set_muted(False); run_for(t, clock, 100); assert t.playing == 'siren'

def test_the_mute_lifts_itself_after_fifteen_minutes():
    t, clock, card, _ = make(); t.tick(); t.set_items([WARN]); t.set_muted(True)
    assert t.mute_left_s() == 900; run_for(t, clock, aw.MUTE_MAX_MS - 1_000, step=1_000); assert t.muted and t.mute_left_s() == 1
    run_for(t, clock, 2_000, step=50); assert not t.muted and t.playing == 'beep'

def test_the_chime_does_not_sound_while_muted_and_does_not_pile_up_after():
    t, clock, card, _ = make(chime_interval_min=1); t.tick(); t.set_muted(True); run_for(t, clock, 5 * 60_000, step=1_000)
    assert card.starts('host_chime') == []; t.set_muted(False); run_for(t, clock, 1_000); assert card.starts('host_chime') == []

def test_the_self_check_goes_on_while_muted():
    t, clock, card, _ = make(check_interval_s=10); t.tick(); t.set_muted(True); card.log.clear(); run_for(t, clock, 25_000, step=1_000)
    assert len(card.probes()) >= 2

class Ing:
    def audit(self, *a, **k): pass
def port_with(audio):
    p = HostPort.__new__(HostPort); p.audio = audio; return p

def test_the_port_mutes_unmutes_and_reports_a_repeat_as_no_change():
    t, clock, card, _ = make(); p = port_with(t)
    assert tuple(p.audio_state()) == (False, 0, False)
    a = p.audio_set_muted(True); assert (a.muted, a.seconds_left, a.changed) == (True, 900, True)
    b = p.audio_set_muted(True); assert b.changed is False and b.muted is True
    c = p.audio_set_muted(False); assert (c.muted, c.changed) == (False, True)

def test_the_port_without_an_audio_thread_is_never_muted():
    p = port_with(None); a = p.audio_set_muted(True); assert (a.muted, a.seconds_left, a.changed) == (False, 0, False) and p.audio_state().muted is False

class FakePort:
    def __init__(self): self.audits, self.muted = [], False
    def authenticate(self, t): return R.Operator(1, 'Ana') if t == 'good-token' else None
    def audit(self, action, operator_id=None, node_id=None, episode_id=None, reason=None): self.audits.append((action, operator_id))
    def recovering_retry_s(self): return 3.0                       # a recovering host must still mute
    def audio_state(self): return R.AudioMuteState(self.muted, 900 if self.muted else 0, False)
    def audio_set_muted(self, m): ch = m != self.muted; self.muted = m; return R.AudioMuteState(m, 900 if m else 0, ch)

def test_the_routes_work_while_recovering_and_audit_only_a_change(tmp_path):
    port = FakePort(); client = TestClient(R.create_app(port, str(tmp_path / 'x.db')), base_url='http://127.0.0.1:8420')
    assert client.get('/api/audio', headers=GOOD).json() == {'muted': False, 'seconds_left': 0}
    assert client.post('/api/audio/mute', json={'muted': True}, headers=GOOD).json() == {'muted': True, 'seconds_left': 900}
    assert client.post('/api/audio/mute', json={'muted': True}, headers=GOOD).status_code == 200
    assert client.post('/api/audio/mute', json={'muted': False}, headers=GOOD).json()['muted'] is False
    assert port.audits == [('HOST_MUTE', 1), ('HOST_UNMUTE', 1)]
    assert client.post('/api/audio/mute', json={'muted': 'maybe'}, headers=GOOD).status_code == 422
    assert client.post('/api/audio/mute', json={'muted': True}).status_code == 401
