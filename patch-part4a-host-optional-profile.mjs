// patch-part4a-host-optional-profile.mjs   (Part 4a of 5)
// HOST SIDE of "everything in Add firefighter is optional". This part changes the DATABASE.
//
// What becomes optional : name, age, height, weight, resting heart rate, smoker (sex, max HR and years of service already were).
// What stays required   : the consent tick, the consent form version and the consent witness (the proof of consent), as you chose.
// What stays checked    : every range (age 16 to 80, height 120 to 230 ...). A value that is given must still be in range.
//                         max HR must be above resting HR only when both are given.
// Alias (FFR-01)        : stays automatic, so a person with no name still shows up everywhere.
// A blank name is "not given" (NULL). Editing a profile can now clear a value (send null) or the name (send blank).
//
//   new   : host/migrations/0011.sql  (rebuilds firefighters and firefighter_assignments without the NOT NULL limits; rows, ids and history are kept)
//           host/tests/test_firefighters_optional.py
//   edits : host/ppe_host/services/firefighters.py, host/ppe_host/api/models.py, host/ppe_host/cli.py
//           host/tests/{test_firefighters,test_firefighter_withdraw,test_db_schema,test_migration_0003,test_cli_backup,test_replay_pause,test_replay_speed}.py
//           (the tests that said "10 migrations", "a blank name is refused" and "a null age is refused" now say the new rule)
//   not touched: the CSV export (it holds the alias only, never a profile field), the audit log (ids and field names only), the wire.
//
// BACKUP STEP (this part changes the database):
//   1. This script copies data/ppe.db and data/ppe_test.db into .patch-backups/part4a-host-optional-profile/db/ BEFORE it writes anything,
//      and refuses to do so while the host is running (a live database has a -wal file). Stop the host (Ctrl+C) first.
//      Use --skip-db-backup only if you have your own copy.
//   2. The host itself makes another online backup and verifies it before it applies migration 0011 at the next start,
//      and puts that backup back if the migration fails.
//   3. The migration runs at the next host start (or with: python -m ppe_host.cli seed-roster --db <file>).
//
// Safe to run more than once. Every edit is checked first. If any one does not match, NOTHING is written.
//
// Run from the repository root:   node patch-part4a-host-optional-profile.mjs
// Undo the code:                  node patch-part4a-host-optional-profile.mjs --revert
//   (If the host already applied migration 0011, the old code refuses that database. Put the saved copy back from .patch-backups/part4a-host-optional-profile/db/ first.)
// Then check (repo root):         python -m pytest host/tests -q
//
// Part 4b (dashboard) should follow straight after: until then the dashboard form still asks for every field.

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';

const ROOT = process.cwd();
const TAG = 'part4a-host-optional-profile';
const BACKUP_DIR = join(ROOT, '.patch-backups', TAG);
const REVERT = process.argv.includes('--revert');
const SKIP_DB = process.argv.includes('--skip-db-backup');

const S = String.raw;

// ---------------------------------------------------------------------------------------------------------------
const EDITS = {
  'host/ppe_host/services/firefighters.py': [
    {
      description: 'helper: an optional text (blank = not given)',
      find: 'def consent_ts_of(date_text, now_ms):',
      replace: S`def _opt_text(name, v, limit):
    """Part 4a: an optional text. Blank or None is "not given" and gives None; a text that is too long is refused."""
    s = (v or '').strip()
    if not s: return None
    if len(s) > limit: raise FirefighterError('%s is at most %d characters' % (name, limit))
    return s

def consent_ts_of(date_text, now_ms):`,
    },
    {
      description: 'check_profile: note and signature (only the consent record is required)',
      find: S`def check_profile(*, full_name, age_years, height_cm, weight_kg, resting_hr, smoker, consent, consent_form_version, consent_witness, consent_date=None, sex=None, max_hr=None, years_service=None, now_ms):`,
      replace: S`def check_profile(*, consent, consent_form_version, consent_witness, now_ms, full_name=None, age_years=None, height_cm=None, weight_kg=None, resting_hr=None, smoker=None, consent_date=None, sex=None, max_hr=None, years_service=None):      # Part 4a: only the consent record is required`,
    },
    {
      description: 'check_profile: the name is optional',
      find: S`name = _text('name', full_name, 80); form =`,
      replace: S`name = _opt_text('name', full_name, 80); form =`,
    },
    {
      description: 'check_profile: age, height, weight and resting heart rate are optional',
      find: S`age = _num('age_years', age_years, True, True); h = _num('height_cm', height_cm, True, True); w = _num('weight_kg', weight_kg, True, False); rhr = _num('resting_hr', resting_hr, True, True)`,
      replace: S`age = _num('age_years', age_years, False, True); h = _num('height_cm', height_cm, False, True); w = _num('weight_kg', weight_kg, False, False); rhr = _num('resting_hr', resting_hr, False, True)`,
    },
    {
      description: 'check_profile: max_hr is compared with resting_hr only when both are given',
      find: S`if mhr is not None and mhr <= rhr: raise FirefighterError('max_hr must be above resting_hr')`,
      replace: S`if mhr is not None and rhr is not None and mhr <= rhr: raise FirefighterError('max_hr must be above resting_hr')`,
    },
    {
      description: 'check_profile: smoker is optional',
      find: S`if smoker not in (0, 1, True, False): raise FirefighterError('smoker must be yes or no')`,
      replace: S`if smoker is not None and smoker not in (0, 1, True, False): raise FirefighterError('smoker must be yes or no')`,
    },
    {
      description: 'check_profile: smoker not given stays None',
      find: S`mhr, int(bool(smoker)), ys,`,
      replace: S`mhr, None if smoker is None else int(bool(smoker)), ys,`,
    },
    {
      description: 'add_firefighter: signature',
      find: S`def add_firefighter(conn, now_ms, *, full_name, age_years, height_cm, weight_kg, resting_hr, smoker, consent, consent_form_version, consent_witness, consent_date=None, sex=None, max_hr=None, years_service=None):`,
      replace: S`def add_firefighter(conn, now_ms, *, consent, consent_form_version, consent_witness, full_name=None, age_years=None, height_cm=None, weight_kg=None, resting_hr=None, smoker=None, consent_date=None, sex=None, max_hr=None, years_service=None):`,
    },
    {
      description: 'plan_edit: a blank name clears the name',
      find: S`if k == 'full_name': new[k] = _text('name', v, 80)`,
      replace: S`if k == 'full_name': new[k] = _opt_text('name', v, 80)`,
    },
    {
      description: 'plan_edit: smoker can be cleared',
      find: S`        elif k == 'smoker':
            if v not in (0, 1, True, False): raise FirefighterError('smoker must be yes or no')
            new[k] = int(bool(v))`,
      replace: S`        elif k == 'smoker':
            if v is not None and v not in (0, 1, True, False): raise FirefighterError('smoker must be yes or no')
            new[k] = None if v is None else int(bool(v))`,
    },
    {
      description: 'plan_edit: age, height, weight and resting heart rate can be cleared',
      find: S`        elif k in ('age_years', 'height_cm', 'resting_hr'): new[k] = _num(k, v, True, True)
        elif k == 'weight_kg': new[k] = _num(k, v, True, False)`,
      replace: S`        elif k in ('age_years', 'height_cm', 'resting_hr'): new[k] = _num(k, v, False, True)
        elif k == 'weight_kg': new[k] = _num(k, v, False, False)`,
    },
    {
      description: 'plan_edit: max_hr is compared with resting_hr only when both exist',
      find: S`if new['max_hr'] is not None and new['max_hr'] <= new['resting_hr']: raise FirefighterError('max_hr must be above resting_hr')`,
      replace: S`if new['max_hr'] is not None and new['resting_hr'] is not None and new['max_hr'] <= new['resting_hr']: raise FirefighterError('max_hr must be above resting_hr')`,
    },
  ],

  'host/ppe_host/api/models.py': [
    {
      description: 'FirefighterAddReq: only the consent record is required',
      find: S`class FirefighterAddReq(_Strict):
    full_name: str = Field(min_length=1, max_length=80)      # personal data: stored, shown on the Settings screen only, never in the audit log, the wire or an export
    sex: Optional[Literal['F', 'M', 'X']]
    age_years: int
    height_cm: int
    weight_kg: float
    resting_hr: int
    max_hr: Optional[int]
    smoker: bool
    years_service: Optional[float]
`,
      replace: S`class FirefighterAddReq(_Strict):      # Part 4a: every field is optional except consent, consent_form_version and consent_witness; a field left out or sent as null is "not given"
    full_name: Optional[str] = Field(default=None, max_length=80)      # personal data: stored, shown on the Settings screen only, never in the audit log, the wire or an export; blank = not given
    sex: Optional[Literal['F', 'M', 'X']] = None
    age_years: Optional[int] = None
    height_cm: Optional[int] = None
    weight_kg: Optional[float] = None
    resting_hr: Optional[int] = None
    max_hr: Optional[int] = None
    smoker: Optional[bool] = None
    years_service: Optional[float] = None
`,
    },
    {
      description: 'FirefighterAddReq: the consent date may be left out',
      find: S`    consent_date: Optional[str]                              # YYYY-MM-DD, null = today`,
      replace: S`    consent_date: Optional[str] = None                       # YYYY-MM-DD, null or left out = today`,
    },
    {
      description: 'FirefighterRow: the profile values can be empty',
      find: S`class FirefighterRow(_Strict):
    firefighter_id: int
    alias: str
    full_name: str
    sex: Optional[Literal['F', 'M', 'X']]
    age_years: int
    height_cm: int
    weight_kg: float
    resting_hr: int
    max_hr: Optional[int]
    smoker: bool
    years_service: Optional[float]
`,
      replace: S`class FirefighterRow(_Strict):      # Part 4a: every profile value can be null (not given)
    firefighter_id: int
    alias: str
    full_name: Optional[str]
    sex: Optional[Literal['F', 'M', 'X']]
    age_years: Optional[int]
    height_cm: Optional[int]
    weight_kg: Optional[float]
    resting_hr: Optional[int]
    max_hr: Optional[int]
    smoker: Optional[bool]
    years_service: Optional[float]
`,
    },
  ],

  'host/ppe_host/cli.py': [
    {
      description: 'add-firefighter: smoker not given stays empty',
      find: S`smoker=a.smoker == 'yes', consent=a.consent,`,
      replace: S`smoker=None if a.smoker is None else a.smoker == 'yes', consent=a.consent,`,
    },
    {
      description: 'add-firefighter flags: name, age and height are optional',
      find: S`[('--name', {'required': True, 'help': 'full name, stored for the Settings screen only; the alias FFR-NN is what everything else shows'}), ('--age', {'type': int, 'required': True}), ('--height-cm', {'type': int, 'required': True}),`,
      replace: S`[('--name', {'help': 'full name (optional), stored for the Settings screen only; the alias FFR-NN is what everything else shows'}), ('--age', {'type': int, 'help': 'optional'}), ('--height-cm', {'type': int, 'help': 'optional'}),`,
    },
    {
      description: 'add-firefighter flags: weight, resting heart rate and smoker are optional',
      find: S`('--weight-kg', {'type': float, 'required': True}), ('--resting-hr', {'type': int, 'required': True, 'help': 'resting heart rate in beats per minute'}), ('--smoker', {'choices': ['yes', 'no'], 'required': True}),`,
      replace: S`('--weight-kg', {'type': float, 'help': 'optional'}), ('--resting-hr', {'type': int, 'help': 'resting heart rate in beats per minute (optional)'}), ('--smoker', {'choices': ['yes', 'no'], 'help': 'optional'}),`,
    },
  ],

  // ---- tests that said the old rule ----
  'host/tests/test_firefighters.py': [
    {
      description: 'version list now ends at 11',
      find: 'assert applied_versions(db) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'assert applied_versions(db) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
    {
      description: 'a blank name is no longer refused; a name that is too long still is',
      find: S`(dict(full_name=''), 'name'),`,
      replace: S`(dict(full_name='x' * 81), 'name'),`,
    },
    {
      description: 'a missing age is no longer refused; a bad smoker answer still is',
      find: S`, (dict(age_years=None), 'age_years')])`,
      replace: S`, (dict(smoker='maybe'), 'smoker')])`,
    },
  ],
  'host/tests/test_firefighter_withdraw.py': [
    {
      description: 'an edit can clear the age (it used to be refused as required)',
      find: S`r = edit(client, 1, age_years=None); assert r.status_code == 422 and 'required' in r.json()['detail'] and row(client)['age_years'] == 34`,
      replace: S`r = edit(client, 1, age_years=None); assert r.status_code == 200 and r.json()['changed'] == ['age_years'] and row(client)['age_years'] is None      # Part 4a: optional now`,
    },
    {
      description: 'a blank name in an edit clears the name, so it is not in the refused list any more',
      find: S`(dict(full_name=' '), 'name'), `,
      replace: '',
    },
  ],
  'host/tests/test_db_schema.py': [
    {
      description: 'version list now ends at 11',
      find: 'applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
    {
      description: 'the "database from the future" is now version 12',
      find: S`INSERT INTO schema_version VALUES (11, 1, 'future')`,
      replace: S`INSERT INTO schema_version VALUES (12, 1, 'future')`,
    },
  ],
  'host/tests/test_migration_0003.py': [
    {
      description: 'a fresh database gets 1 to 11',
      find: 'c = fresh(tmp_path); assert applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'c = fresh(tmp_path); assert applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
    {
      description: 'a version 2 database is upgraded through 11',
      find: 'run_migrations(c, str(MIG), 2) == [3, 4, 5, 6, 7, 8, 9, 10] and applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'run_migrations(c, str(MIG), 2) == [3, 4, 5, 6, 7, 8, 9, 10, 11] and applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
  ],
  'host/tests/test_cli_backup.py': [
    {
      description: 'version list now ends at 11',
      find: 'applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
  ],
  'host/tests/test_replay_pause.py': [
    {
      description: 'an upgrade from 3 applies 4 to 11',
      find: 'run_migrations(c, str(MIG), 2) == [4, 5, 6, 7, 8, 9, 10] and applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'run_migrations(c, str(MIG), 2) == [4, 5, 6, 7, 8, 9, 10, 11] and applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
  ],
  'host/tests/test_replay_speed.py': [
    {
      description: 'an upgrade from 4 applies 5 to 11',
      find: 'run_migrations(c, str(MIG), 2) == [5, 6, 7, 8, 9, 10] and applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]',
      replace: 'run_migrations(c, str(MIG), 2) == [5, 6, 7, 8, 9, 10, 11] and applied_versions(c) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]',
    },
  ],
};

// ---------------------------------------------------------------------------------------------------------------
const MIGRATION_0011 = S`-- Migration 0011: every firefighter profile field except the consent record is optional (Part 4a)
-- SQLite cannot drop NOT NULL, so firefighters and its child firefighter_assignments are rebuilt: rows are parked in temp tables, the child and then the parent are dropped, both are created again
-- with the same rules (name, age, height, weight, resting heart rate and smoker may now be NULL; the range CHECKs stay and a NULL passes them; consent_ts, consent_form_version, consent_witness stay NOT NULL),
-- and the rows are put back with their ids. No foreign key is ever violated, so no PRAGMA is needed inside the migration transaction.
CREATE TEMP TABLE ff_park AS SELECT * FROM firefighters;
CREATE TEMP TABLE ffa_park AS SELECT * FROM firefighter_assignments;
DROP TABLE firefighter_assignments;
DROP TABLE firefighters;
CREATE TABLE firefighters (
  firefighter_id INTEGER PRIMARY KEY,
  alias TEXT NOT NULL UNIQUE,
  full_name TEXT CHECK (full_name IS NULL OR length(full_name) BETWEEN 1 AND 80),
  sex TEXT CHECK (sex IN ('F','M','X')),
  age_years INTEGER CHECK (age_years BETWEEN 16 AND 80),
  height_cm INTEGER CHECK (height_cm BETWEEN 120 AND 230),
  weight_kg REAL CHECK (weight_kg BETWEEN 30 AND 250),
  resting_hr INTEGER CHECK (resting_hr BETWEEN 30 AND 120),
  max_hr INTEGER CHECK (max_hr BETWEEN 100 AND 230),
  smoker INTEGER CHECK (smoker IN (0,1)),
  years_service REAL CHECK (years_service BETWEEN 0 AND 60),
  consent_ts INTEGER NOT NULL,
  consent_form_version TEXT NOT NULL CHECK (length(consent_form_version) BETWEEN 1 AND 40),
  consent_witness TEXT NOT NULL CHECK (length(consent_witness) BETWEEN 1 AND 80),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_ts INTEGER NOT NULL,
  consent_withdrawn_ts INTEGER,
  consent_withdrawal_form TEXT,
  consent_withdrawal_witness TEXT
);
CREATE TABLE firefighter_assignments (
  assignment_id INTEGER PRIMARY KEY,
  node_id INTEGER NOT NULL REFERENCES roster(node_id),
  firefighter_id INTEGER NOT NULL REFERENCES firefighters(firefighter_id),
  start_ts INTEGER NOT NULL,
  end_ts INTEGER,
  CHECK (end_ts IS NULL OR end_ts >= start_ts)
);
CREATE UNIQUE INDEX uq_assignment_open_node ON firefighter_assignments(node_id) WHERE end_ts IS NULL;
CREATE UNIQUE INDEX uq_assignment_open_firefighter ON firefighter_assignments(firefighter_id) WHERE end_ts IS NULL;
CREATE INDEX idx_assignment_firefighter ON firefighter_assignments(firefighter_id, start_ts);
INSERT INTO firefighters(firefighter_id, alias, full_name, sex, age_years, height_cm, weight_kg, resting_hr, max_hr, smoker, years_service, consent_ts, consent_form_version, consent_witness, active, created_ts, consent_withdrawn_ts, consent_withdrawal_form, consent_withdrawal_witness)
  SELECT firefighter_id, alias, full_name, sex, age_years, height_cm, weight_kg, resting_hr, max_hr, smoker, years_service, consent_ts, consent_form_version, consent_witness, active, created_ts, consent_withdrawn_ts, consent_withdrawal_form, consent_withdrawal_witness FROM ff_park ORDER BY firefighter_id;
INSERT INTO firefighter_assignments(assignment_id, node_id, firefighter_id, start_ts, end_ts) SELECT assignment_id, node_id, firefighter_id, start_ts, end_ts FROM ffa_park ORDER BY assignment_id;
DROP TABLE ff_park;
DROP TABLE ffa_park;
`;

const TEST_PY = S`"""Part 4a: every firefighter profile field except the consent record is optional. Migration 0011 rebuilds firefighters and firefighter_assignments without the NOT NULL limits; the service, the models, the CLI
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
`;

const NEW_FILES = {
  'host/migrations/0011.sql': MIGRATION_0011,
  'host/tests/test_firefighters_optional.py': TEST_PY,
};

// ---------------------------------------------------------------------------------------------------------------
const rel = (p) => join(ROOT, p);
const backupOf = (p) => join(BACKUP_DIR, p);
const DB_FILES = ['data/ppe.db', 'data/ppe_test.db'];
const dbHome = () => process.env.PPE_HOME || ROOT;

function revert() {
  for (const p of Object.keys(EDITS)) {
    if (existsSync(backupOf(p))) { copyFileSync(backupOf(p), rel(p)); console.log('[revert] restored ' + p); }
    else console.log('[skip] no backup for ' + p + ' (nothing to restore)');
  }
  for (const p of Object.keys(NEW_FILES)) {
    if (existsSync(rel(p))) { rmSync(rel(p)); console.log('[revert] removed ' + p); }
  }
  console.log('\nNote: if the host already applied migration 0011 to a database, the old code refuses that database ("newer than the code").');
  console.log('Put the saved copy back from .patch-backups/' + TAG + '/db/ (stop the host first), or keep the new code.');
}

// Phase 1: work out every edit in memory. Nothing is written yet.
function plan() {
  const out = []; let problems = 0;
  for (const [p, edits] of Object.entries(EDITS)) {
    if (!existsSync(rel(p))) { console.error('[FAIL] ' + p + ': file not found. Run this from the repository root.'); problems++; continue; }
    let text = readFileSync(rel(p), 'utf8');
    const crlf = text.includes('\r\n'); if (crlf) text = text.replace(/\r\n/g, '\n'); // Windows checkouts
    const before = text; let bad = false;
    for (const { description, find, replace } of edits) {
      if (replace !== '' && text.includes(replace)) { console.log('[ok] ' + p + ': already applied (' + description + ')'); continue; }
      const n = text.split(find).length - 1;
      if (n !== 1) {
        if (replace === '' && n === 0) { console.log('[ok] ' + p + ': already applied (' + description + ')'); continue; }
        console.error('[FAIL] ' + p + ': "' + description + '" found ' + n + ' times (expected 1). The file differs from what this script expects.'); problems++; bad = true; break;
      }
      text = text.replace(find, () => replace); console.log('[patch] ' + p + ': ' + description);
    }
    if (!bad && text !== before) out.push({ p, text: crlf ? text.replace(/\n/g, '\r\n') : text });
  }
  return { out, problems };
}

// The database backup step. Returns false when it must stop (the host seems to be running).
function backupDatabases() {
  if (SKIP_DB) { console.log('[skip] database backup (--skip-db-backup). Make sure you have your own copy of data/ppe.db.'); return true; }
  const found = DB_FILES.map((f) => join(dbHome(), f)).filter(existsSync);
  if (found.length === 0) { console.log('[note] no data/ppe.db found under ' + dbHome() + ' (nothing to back up here). On the host laptop, copy data/ppe.db yourself before the next host start.'); return true; }
  for (const f of found) {
    const wal = f + '-wal';
    if (existsSync(wal) && statSync(wal).size > 0) {
      console.error('[FAIL] ' + f + ' has an open write-ahead log, so the host is probably running. Stop the host (Ctrl+C), then run this again. NOTHING was written.');
      return false;
    }
  }
  for (const f of found) {
    const dest = join(BACKUP_DIR, 'db', basename(f) + '.before-0011');
    if (existsSync(dest)) { console.log('[ok] database backup already there: ' + dest); continue; }
    mkdirSync(dirname(dest), { recursive: true }); copyFileSync(f, dest); console.log('[backup] ' + f + '  ->  ' + dest);
  }
  return true;
}

if (REVERT) { revert(); process.exit(0); }
if (!existsSync(rel('host/ppe_host/services/firefighters.py'))) { console.error('Run this from the repository root (the folder that holds "host" and "dashboard").'); process.exit(1); }

const { out, problems } = plan();
if (problems > 0) { console.error('\nStopped: ' + problems + ' problem(s) above. NOTHING was written. Send me the [FAIL] lines.'); process.exit(1); }
if (!backupDatabases()) process.exit(1);

// Phase 2: back up the files, then write.
for (const { p, text } of out) {
  if (!existsSync(backupOf(p))) { mkdirSync(dirname(backupOf(p)), { recursive: true }); copyFileSync(rel(p), backupOf(p)); console.log('[backup] ' + p); }
  writeFileSync(rel(p), text, 'utf8');
}
for (const [p, content] of Object.entries(NEW_FILES)) {
  if (existsSync(rel(p))) {
    if (readFileSync(rel(p), 'utf8').replace(/\r\n/g, '\n') === content) { console.log('[ok] ' + p + ': already there'); continue; }
    console.error('[warn] ' + p + ' exists and differs. It was NOT overwritten (a migration file must never change once written). Delete it only if you know it was never applied.'); continue;
  }
  mkdirSync(dirname(rel(p)), { recursive: true }); writeFileSync(rel(p), content, 'utf8'); console.log('[new] ' + p);
}
console.log('\nDone. Run from the repo root:  python -m pytest host/tests -q');
console.log('The migration is applied at the next host start (it makes its own verified backup first).');
console.log('Then run Part 4b so the dashboard form matches.');
