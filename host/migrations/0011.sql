-- Migration 0011: every firefighter profile field except the consent record is optional (Part 4a)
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
