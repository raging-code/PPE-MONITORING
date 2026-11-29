-- Migration 0010: muting the host alarm (S7-12, ADR 0082)
INSERT INTO audit_actions(action) VALUES ('HOST_MUTE'),('HOST_UNMUTE');
