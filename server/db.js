import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sampleCases } from './samples.js';

const path = process.env.DB_PATH || './data/neurobuddy.db';
if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });

export const db = new DatabaseSync(path);
db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('patient', 'doctor')),
    age           INTEGER,
    gender        TEXT,
    history       TEXT,
    is_sample     INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS assessments (
    id              INTEGER PRIMARY KEY,
    patient_id      INTEGER NOT NULL REFERENCES users(id),
    status          TEXT NOT NULL DEFAULT 'in_progress',
    crisis          INTEGER NOT NULL DEFAULT 0,
    severity        TEXT,
    risk_score      INTEGER,
    sentiment       REAL,
    summary         TEXT,
    symptoms        TEXT,
    recommendations TEXT,
    engine          TEXT,
    doctor_note     TEXT,
    reviewed_at     TEXT,
    created_at      TEXT NOT NULL,
    completed_at    TEXT
  );

  CREATE TABLE IF NOT EXISTS messages (
    id            INTEGER PRIMARY KEY,
    assessment_id INTEGER NOT NULL REFERENCES assessments(id),
    role          TEXT NOT NULL CHECK (role IN ('user', 'bot')),
    content       TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_assessments_patient ON assessments(patient_id);
  CREATE INDEX IF NOT EXISTS idx_messages_assessment ON messages(assessment_id);
`);

export const now = () => new Date().toISOString();
export const one = (sql, ...args) => db.prepare(sql).get(...args);
export const all = (sql, ...args) => db.prepare(sql).all(...args);
export const run = (sql, ...args) => db.prepare(sql).run(...args);

function seedDoctor() {
  const email = process.env.DOCTOR_EMAIL || 'doctor@neurobuddy.app';
  const existing = one('SELECT id FROM users WHERE email = ?', email);
  let password = process.env.DOCTOR_PASSWORD;

  if (!password) {
    if (existing) return;
    password = randomBytes(6).toString('hex');
    console.log(`DOCTOR_PASSWORD is not set. Generated doctor login: ${email} / ${password}`);
  }

  const hash = bcrypt.hashSync(password, 10);
  if (existing) {
    // Keeps the login in step with the environment variable.
    run("UPDATE users SET password_hash = ? WHERE id = ? AND role = 'doctor'", hash, existing.id);
  } else {
    run(
      "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Dr. Demo', ?, ?, 'doctor', ?)",
      email, hash, now(),
    );
  }
}

// Invented patients, marked as samples in the UI, so the dashboard is not empty.
function seedSamples() {
  if (one('SELECT id FROM users WHERE is_sample = 1')) return;
  const unusableHash = bcrypt.hashSync(randomBytes(24).toString('hex'), 10);

  sampleCases.forEach((c, i) => {
    const start = Date.now() - c.hoursAgo * 3600_000;
    const at = (minutes) => new Date(start + minutes * 60_000).toISOString();
    const patient = run(
      `INSERT INTO users (name, email, password_hash, role, age, gender, history, is_sample, created_at)
       VALUES (?, ?, ?, 'patient', ?, ?, ?, 1, ?)`,
      c.name, `sample${i + 1}@neurobuddy.invalid`, unusableHash, c.age, c.gender, c.history, at(0),
    ).lastInsertRowid;
    const id = run(
      `INSERT INTO assessments (patient_id, status, crisis, severity, risk_score, sentiment, summary,
         symptoms, recommendations, engine, created_at, completed_at)
       VALUES (?, 'completed', ?, ?, ?, ?, ?, ?, ?, 'sample', ?, ?)`,
      patient, c.severity === 'Critical' ? 1 : 0, c.severity, c.riskScore, c.sentiment, c.summary,
      JSON.stringify(c.symptoms), JSON.stringify(c.recommendations), at(0), at(c.minutes),
    ).lastInsertRowid;
    c.messages.forEach(([role, content], n) =>
      run('INSERT INTO messages (assessment_id, role, content, created_at) VALUES (?, ?, ?, ?)',
        id, role, content, at(n)));
  });
}

seedDoctor();
seedSamples();
