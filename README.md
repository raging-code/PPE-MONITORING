# PPE Monitoring System

Design of record: `docs/PPE_Software_Design_Compact_Rev3_45.docx` (frozen at Rev 3.45). Build order: `docs/CODING_GUIDE.md`.
Small plain-text pieces of the design for uploading to a chat: `docs/design/` (see `docs/design/INDEX.md`).

Checks that work after Part 1 (run from this folder, Python 3.12 or newer, `pip install cryptography`):

    python tools/test_vectors.py     # 24 frames and 4 beacons, all match
    python tools/doc_lint.py         # design document consistency
    python -c "import sqlite3; sqlite3.connect(':memory:').executescript(open('host/migrations/0001.sql').read())"

Secrets (the CMAC key, `server_salt`) never go in this repository: see `.gitignore`.
## Create account
.\.venv\Scripts\python.exe -m ppe_host.cli create-operator --name "name"

# A new account has no PIN yet, so it cannot log in with a PIN until you set one.

# Option A: let the system pick a random PIN (6 digits):
.\.venv\Scripts\python.exe -m ppe_host.cli set-pin --operator-id 1

It prints the PIN once. Tell it to the person privately.
# Option B: choose the PIN yourself (the typing is hidden, and you type it twice):
.\.venv\Scripts\python.exe -m ppe_host.cli set-pin --operator-id 1 --prompt

## Disable account
.\.venv\Scripts\python.exe -m ppe_host.cli disable-operator --operator-id 1