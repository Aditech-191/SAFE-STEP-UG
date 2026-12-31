'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  migrate(db);
  return db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('child', 'guardian', 'counselor', 'admin')),
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trusted_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      contact_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      channel_type TEXT NOT NULL CHECK (channel_type IN ('guardian', 'counselor', 'helpline')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evidence_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id TEXT NOT NULL,
      owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_label TEXT NOT NULL,
      snippet TEXT NOT NULL,
      risk_type TEXT NOT NULL,
      integrity_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(owner_user_id, incident_id)
    );

    CREATE TABLE IF NOT EXISTS escalation_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      contact_id INTEGER NOT NULL REFERENCES trusted_contacts(id) ON DELETE CASCADE,
      evidence_id INTEGER REFERENCES evidence_records(id) ON DELETE SET NULL,
      snippet TEXT NOT NULL,
      child_note TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending_review', 'acknowledged', 'closed')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      metadata_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_contacts_owner ON trusted_contacts(owner_user_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_owner ON evidence_records(owner_user_id);
    CREATE INDEX IF NOT EXISTS idx_escalations_owner ON escalation_requests(owner_user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_user_id);
  `);
}

function writeAuditLog(db, { actorUserId, action, targetType, targetId, metadata = {} }) {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    actorUserId ?? null,
    String(action),
    String(targetType),
    String(targetId),
    JSON.stringify(metadata),
    new Date().toISOString()
  );
}

module.exports = {
  openDatabase,
  writeAuditLog
};
