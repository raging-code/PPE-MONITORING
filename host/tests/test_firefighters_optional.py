"""Part 4a: every firefighter profile field except the consent record is optional. Migration 0011 rebuilds firefighters and firefighter_assignments without the NOT NULL limits; the service, the models, the CLI
and the routes accept a profile that holds only the consent tick, the form version and the witness. Ranges still apply to a value that is given. Requirements: REQ-API-002."""
import pathlib, shutil, sqlite3, sys
import pytest
from fastapi.testclient import TestClient
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from ppe_host import cli
from ppe_host.api import api_rest as R
from ppe_host.io.db_writer import connect_db, run_migrations, applied_versions
from ppe_host.services import firefighters as F
from test_firefighters_rest import DbPort, add, GOOD, NOW

MIG = pathlib.Path(__file__).resolve().parents[1] / 'migrations'
CONSENT = dict(consent=True, consent_form_version='v1', consent_witness='Witness One')
FULL = dict(full_name='Sam Example', age_years=34, height_cm=180, weight_kg=82.5, resting_hr=58, smoker=False, **CONSENT)
EMPTY_KEYS = ('full_name', 'sex', 'age_years', 'height_cm', 'weight_kg', 'resting_hr', 'max_hr', 'smoker', 'years_service')

@pytest.fixture
def db(tmp_path):
    p = tmp_path / 'live.db'; assert cli.main(['seed-roster', '--db', str(p)]) == 0; c = connect_db(p); yield c; c.close()

@pytest.fixture
def rig(tmp_path):
    p = tmp_path / 'live.db'; assert cli.main(['seed-roster', '--db', str(p)]) == 0; port = DbPort(p)
    return TestClient(R.create_app(port, p), base_url='http://127.0.0.1:8420', raise_server_exceptions=False), port

def audit(c): return c.execute('SELECT action, node_id, reason FROM audit_events ORDER BY audit_id').fetchall()

# ---- migration 0011 ----
def test_migration_0011_keeps_every_row_and_assignment_and_drops_only_the_profile_limits(tmp_path):
    old = tmp_path / 'm10'; old.mkdir()
    for f in MIG.glob('0*.sql'):
        if f.name != '0011.sql': shutil.copy(f, old / f.name)
    c = connect_db(tmp_path / 'old.db'); assert run_migrations(c, str(old), 1) == list(range(1, 11))
    c.execute("INSERT INTO roster(node_id, alias, active) VALUES (1, 'FF-01', 1), (2, 'FF-02', 1)")
    for i, n in ((1, 'Sam'), (2, 'Pat')):
        c.execute('INSERT INTO firefighters(firefighter_id, alias, full_name, sex, age_years, height_cm, weight_kg, resting_hr, smoker, consent_ts, consent_form_version, consent_witness, active, created_ts)'
                  " VALUES (?, ?, ?, 'M', 30, 180, 80.5, 60, 0, ?, 'v1', 'W', 1, ?)", (i, 'FFR-%02d' % i, n, NOW, NOW))
    c.execute("UPDATE firefighters SET consent_withdrawn_ts = 5, consent_withdrawal_form = 'F1', consent_withdrawal_witness = 'W2' WHERE firefighter_id = 2")
    c.execute('INSERT INTO firefighter_assignments(node_id, firefighter_id, start_ts) VALUES (1, 1, 10)')
    people = c.execute('SELECT * FROM firefighters ORDER BY 1').fetchall(); wear = c.execute('SELECT * FROM firefighter_assignments').fetchall()
    assert run_migrations(c, str(MIG), 2) == [11] and applied_versions(c) == list(range(1, 12))
    assert c.execute('SELECT * FROM firefighters ORDER BY 1').fetchall() == people and c.execute('SELECT * FROM firefighter_assignments').fetchall() == wear
    assert c.execute('PRAGMA foreign_key_check').fetchall() == [] and c.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
    assert {r[1] for r in c.execute('PRAGMA table_info(firefighters)') if r[3]} == {'alias', 'consent_ts', 'consent_form_version', 'consent_witness', 'active', 'created_ts'}
    with pytest.raises(sqlite3.IntegrityError): c.execute('INSERT INTO firefighter_assignments(node_id, firefighter_id, start_ts) VALUES (1, 2, 11)')      # the node is already worn (unique index is back)
    with pytest.raises(sqlite3.IntegrityError): c.execute('INSERT INTO firefighter_assignments(node_id, firefighter_id, start_ts) VALUES (2, 99, 11)')     # no such firefighter (foreign key is back)
    assert run_migrations(c, str(MIG), 3) == []

def test_the_database_still_refuses_a_missing_consent_record_and_a_value_out_of_range(db):
    ins = 'INSERT INTO firefighters(alias, consent_ts, consent_form_version, consent_witness, created_ts%s) VALUES (?, 1, ?, ?, 1%s)'
    for form, witness in ((None, 'W'), ('v1', None), ('', 'W'), ('v1', '')):
        with pytest.raises(sqlite3.IntegrityError): db.execute(ins % ('', ''), ('x', form, witness))
    with pytest.raises(sqlite3.IntegrityError): db.execute(ins % (', age_years', ', ?'), ('x', 'v1', 'W', 15))
    with pytest.raises(sqlite3.IntegrityError): db.execute(ins % (', full_name', ', ?'), ('x', 'v1', 'W', ''))
    db.execute(ins % ('', ''), ('ok', 'v1', 'W')); assert db.execute('SELECT age_years, full_name, smoker FROM firefighters').fetchone() == (None, None, None)

# ---- the service ----
def test_a_profile_with_only_the_consent_record_is_saved_with_an_alias_and_empty_values(db):
    assert F.add_firefighter(db, NOW, **CONSENT) == (1, 'FFR-01')
    r = db.execute('SELECT ' + ', '.join(EMPTY_KEYS) + ', consent_form_version, consent_witness, active FROM firefighters WHERE firefighter_id = 1').fetchone()
    assert r == (None,) * 9 + ('v1', 'Witness One', 1)
    row = F.list_firefighters(db, show_names=True)[0]; assert row['alias'] == 'FFR-01' and all(row[k] is None for k in EMPTY_KEYS) and row['node_id'] is None
    assert [x[0] for x in audit(db)] == ['FIREFIGHTER_ADDED'] and 'None' not in audit(db)[0][2]

@pytest.mark.parametrize('over, word', [(dict(consent=False), 'consent'), (dict(consent=None), 'consent'), (dict(consent_witness=' '), 'witness'), (dict(consent_form_version=''), 'form version'),
    (dict(full_name='x' * 81), 'name'), (dict(age_years=15), 'age_years'), (dict(height_cm=300), 'height_cm'), (dict(weight_kg=20), 'weight_kg'), (dict(resting_hr=20), 'resting_hr'),
    (dict(max_hr=58), 'max_hr'), (dict(sex='Q'), 'sex'), (dict(smoker='maybe'), 'smoker'), (dict(consent_date='2999-01-01'), 'future')])
def test_what_is_given_is_still_checked_and_the_consent_record_is_still_required(db, over, word):
    with pytest.raises(F.FirefighterError, match=word): F.add_firefighter(db, NOW, **{**FULL, **over})
    assert db.execute('SELECT COUNT(*) FROM firefighters').fetchone()[0] == 0 and audit(db) == []

def test_a_blank_name_is_not_given_and_max_hr_is_compared_only_when_both_exist(db):
    F.add_firefighter(db, NOW, **{**FULL, 'full_name': '   '}); assert db.execute('SELECT full_name FROM firefighters WHERE firefighter_id = 1').fetchone()[0] is None
    F.add_firefighter(db, NOW, max_hr=150, **CONSENT); assert db.execute('SELECT max_hr, resting_hr FROM firefighters WHERE firefighter_id = 2').fetchone() == (150, None)
    with pytest.raises(F.FirefighterError, match='max_hr'): F.add_firefighter(db, NOW, resting_hr=60, max_hr=60, **CONSENT)

def test_an_edit_can_clear_a_value_and_the_name_and_reports_the_field_names_only(db):
    F.add_firefighter(db, NOW, **FULL)
    outcome, stmts, reason, alias, changed = F.plan_edit(db, 1, {'age_years': None, 'full_name': ' ', 'smoker': None}, NOW)
    assert (outcome, alias, changed) == ('changed', 'FFR-01', ['full_name', 'age_years', 'smoker']) and 'Sam' not in reason and '34' not in reason
    for sql, params in stmts: db.execute(sql, params)
    assert db.execute('SELECT full_name, age_years, smoker, height_cm FROM firefighters').fetchone() == (None, None, None, 180)
    outcome, stmts, *_ = F.plan_edit(db, 1, {'resting_hr': None, 'max_hr': 100}, NOW); assert outcome == 'changed'
    for sql, params in stmts: db.execute(sql, params)
    assert db.execute('SELECT resting_hr, max_hr FROM firefighters').fetchone() == (None, 100)
    assert F.plan_edit(db, 1, {'age_years': None}, NOW)[0] == 'unchanged'      # already empty, nothing to write
    with pytest.raises(F.FirefighterError, match='age_years'): F.plan_edit(db, 1, {'age_years': 15}, NOW)

def test_the_cli_adds_a_profile_with_only_the_consent_record(tmp_path, capsys):
    p = tmp_path / 'c.db'; assert cli.main(['seed-roster', '--db', str(p)]) == 0; capsys.readouterr()
    base = ['add-firefighter', '--consent-form-version', 'v1', '--consent-witness', 'W One', '--db', str(p)]
    assert cli.main(base) == 1 and 'consent must be given' in capsys.readouterr().err
    assert cli.main(base + ['--consent']) == 0 and 'FFR-01' in capsys.readouterr().out
    assert cli.main(['list-firefighters', '--db', str(p)]) == 0 and 'FFR-01' in capsys.readouterr().out

# ---- the routes ----
def test_the_route_accepts_only_the_consent_record_and_lists_empty_values(rig):
    client, port = rig
    r = client.post('/api/firefighters', json=CONSENT, headers=GOOD); assert r.status_code == 200 and r.json() == {'firefighter_id': 1, 'alias': 'FFR-01'}
    x = client.get('/api/firefighters', headers=GOOD).json()[0]
    assert x['alias'] == 'FFR-01' and x['active'] is True and all(x[k] is None for k in EMPTY_KEYS)
    assert [a['action'] for a in port.audits] == ['FIREFIGHTER_ADDED']

def test_the_route_still_needs_the_consent_record_and_still_checks_ranges(rig):
    client, port = rig
    for body in ({}, {**CONSENT, 'consent': False}, {k: v for k, v in CONSENT.items() if k != 'consent_witness'}, {**CONSENT, 'consent_form_version': ' '}, {**CONSENT, 'age_years': 99}):
        assert client.post('/api/firefighters', json=body, headers=GOOD).status_code == 422
    assert client.get('/api/firefighters', headers=GOOD).json() == [] and port.audits == []

def test_a_full_profile_still_works_and_an_edit_can_clear_the_age(rig):
    client, port = rig; assert add(client).status_code == 200
    r = client.post('/api/firefighters/edit', json={'firefighter_id': 1, 'age_years': None}, headers=GOOD)
    assert r.status_code == 200 and r.json()['changed'] == ['age_years']
    x = client.get('/api/firefighters', headers=GOOD).json()[0]; assert x['age_years'] is None and x['height_cm'] == 180 and x['full_name'] == 'Sam Example'
