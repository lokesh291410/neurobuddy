import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { all, now, one, run } from './db.js';
import { buildReport, chatReply, geminiEnabled } from './ai.js';

const SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex');
const MAX_ANSWERS = 15;
const GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'];

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Small in-memory limiter: protects logins and the Gemini quota.
function limit(name, max, minutes, keyOf) {
  const hits = new Map();
  setInterval(() => hits.clear(), minutes * 60_000).unref();
  return (req, _res, next) => {
    const key = keyOf(req);
    const count = (hits.get(key) || 0) + 1;
    hits.set(key, count);
    if (count > max) throw new HttpError(429, `Too many ${name}. Please wait a few minutes.`);
    next();
  };
}
const authLimit = limit('attempts', 60, 10, (req) => req.ip);
const aiLimit = limit('messages', 60, 10, (req) => req.user.id);

function auth(role) {
  return (req, _res, next) => {
    let payload;
    try {
      payload = jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new HttpError(401, 'Please log in again.');
    }
    // The email check stops an old token from matching a new user after the database is reset.
    const user = one('SELECT id, name, email, role FROM users WHERE id = ?', payload.id);
    if (!user || user.email !== payload.email) throw new HttpError(401, 'Please log in again.');
    if (user.role !== role) throw new HttpError(403, 'You do not have access to this page.');
    req.user = user;
    next();
  };
}

const session = (user) => ({
  token: jwt.sign({ id: user.id, email: user.email }, SECRET, { expiresIn: '8h' }),
  user: { name: user.name, role: user.role },
});

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

app.get('/api/health', (_req, res) => res.json({ ok: true, gemini: geminiEnabled() }));

app.post('/api/signup', authLimit, async (req, res) => {
  const body = req.body || {};
  const name = text(body.name, 80);
  const email = text(body.email, 120).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const age = Number(body.age);
  if (!name) throw new HttpError(400, 'Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email.');
  if (password.length < 8 || password.length > 72) throw new HttpError(400, 'Password must be 8 to 72 characters.');
  if (!Number.isInteger(age) || age < 13 || age > 120) throw new HttpError(400, 'Age must be between 13 and 120.');
  if (!GENDERS.includes(body.gender)) throw new HttpError(400, 'Please choose a gender option.');

  const hash = await bcrypt.hash(password, 10);
  if (one('SELECT id FROM users WHERE email = ?', email)) throw new HttpError(409, 'This email already has an account.');
  const { lastInsertRowid } = run(
    `INSERT INTO users (name, email, password_hash, role, age, gender, history, created_at)
     VALUES (?, ?, ?, 'patient', ?, ?, ?, ?)`,
    name, email, hash, age, body.gender, text(body.history, 500) || 'None reported', now(),
  );
  res.status(201).json(session(one('SELECT * FROM users WHERE id = ?', lastInsertRowid)));
});

app.post('/api/login', authLimit, async (req, res) => {
  const user = one('SELECT * FROM users WHERE email = ?', text(req.body?.email, 120));
  const ok = user && (await bcrypt.compare(String(req.body?.password || ''), user.password_hash));
  if (!ok) throw new HttpError(401, 'Wrong email or password.');
  res.json(session(user));
});

// ---------- Patient ----------

const messagesOf = (id) => all('SELECT role, content FROM messages WHERE assessment_id = ? ORDER BY id', id);
const addMessage = (id, role, content) =>
  run('INSERT INTO messages (assessment_id, role, content, created_at) VALUES (?, ?, ?, ?)', id, role, content, now());

function view(row) {
  return {
    ...row,
    crisis: Boolean(row.crisis),
    symptoms: JSON.parse(row.symptoms || '[]'),
    recommendations: JSON.parse(row.recommendations || '[]'),
  };
}

// What a patient may see: everything except the doctor's private note.
function patientView(row) {
  const { doctor_note, ...rest } = view(row);
  return rest;
}

function ownAssessment(req) {
  const row = one('SELECT * FROM assessments WHERE id = ? AND patient_id = ?', Number(req.params.id) || 0, req.user.id);
  if (!row) throw new HttpError(404, 'Assessment not found.');
  return row;
}

app.get('/api/assessments', auth('patient'), (req, res) => {
  res.json(all('SELECT * FROM assessments WHERE patient_id = ? ORDER BY id DESC', req.user.id).map(patientView));
});

app.post('/api/assessments', auth('patient'), (req, res) => {
  // An unfinished check-in is resumed instead of starting a second one.
  let row = one("SELECT * FROM assessments WHERE patient_id = ? AND status = 'in_progress'", req.user.id);
  if (!row) {
    const { lastInsertRowid: id } = run('INSERT INTO assessments (patient_id, created_at) VALUES (?, ?)', req.user.id, now());
    addMessage(id, 'bot', `Hi ${req.user.name.split(' ')[0]}, I am NeuroBuddy, an AI assistant. I will ask a few short questions and prepare a report for your doctor. What has been on your mind lately?`);
    row = one('SELECT * FROM assessments WHERE id = ?', id);
  }
  res.status(201).json({ ...patientView(row), messages: messagesOf(row.id) });
});

// One AI call per assessment at a time, so a double click cannot mix up the chat.
const busy = new Set();
async function exclusive(id, work) {
  if (busy.has(id)) throw new HttpError(409, 'Still working on your last message.');
  busy.add(id);
  try {
    return await work();
  } finally {
    busy.delete(id);
  }
}

app.post('/api/assessments/:id/messages', auth('patient'), aiLimit, async (req, res) => {
  const row = ownAssessment(req);
  const content = text(req.body?.content, 1000);
  if (!content) throw new HttpError(400, 'Please type a message.');
  if (row.status !== 'in_progress') throw new HttpError(409, 'This check-in is already finished.');

  await exclusive(row.id, async () => {
    const history = messagesOf(row.id);
    if (history.filter((m) => m.role === 'user').length >= MAX_ANSWERS) {
      throw new HttpError(409, 'That is enough for a report. Please press "Finish and see report".');
    }
    const result = await chatReply([...history, { role: 'user', content }]);
    addMessage(row.id, 'user', content);
    addMessage(row.id, 'bot', result.reply);
    if (result.crisis) run('UPDATE assessments SET crisis = 1 WHERE id = ?', row.id);
    res.json({ reply: result.reply, crisis: Boolean(row.crisis) || result.crisis, engine: result.engine });
  });
});

app.post('/api/assessments/:id/finish', auth('patient'), aiLimit, async (req, res) => {
  const row = ownAssessment(req);
  if (row.status === 'completed') return res.json(patientView(row));

  await exclusive(row.id, async () => {
    const history = messagesOf(row.id);
    if (!history.some((m) => m.role === 'user')) throw new HttpError(400, 'Please answer at least one question first.');
    const r = await buildReport(history, Boolean(row.crisis));
    run(
      `UPDATE assessments SET status = 'completed', crisis = ?, severity = ?, risk_score = ?, sentiment = ?,
         summary = ?, symptoms = ?, recommendations = ?, engine = ?, completed_at = ? WHERE id = ?`,
      r.severity === 'Critical' ? 1 : 0, r.severity, r.riskScore, r.sentiment, r.summary,
      JSON.stringify(r.symptoms), JSON.stringify(r.recommendations), r.engine, now(), row.id,
    );
    res.json(patientView(one('SELECT * FROM assessments WHERE id = ?', row.id)));
  });
});

// ---------- Doctor ----------

const REPORTS = `
  SELECT a.*, u.name AS patient_name, u.age, u.gender, u.history, u.is_sample
  FROM assessments a JOIN users u ON u.id = a.patient_id
  WHERE a.status = 'completed'`;

app.get('/api/doctor/reports', auth('doctor'), (_req, res) => {
  const reports = all(`${REPORTS}
    ORDER BY CASE a.severity WHEN 'Critical' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,
             a.completed_at DESC`);
  res.json(reports.map(view));
});

app.get('/api/doctor/reports/:id', auth('doctor'), (req, res) => {
  const row = one(`${REPORTS} AND a.id = ?`, Number(req.params.id) || 0);
  if (!row) throw new HttpError(404, 'Report not found.');
  const timeline = all(
    "SELECT id, severity, risk_score, completed_at FROM assessments WHERE patient_id = ? AND status = 'completed' ORDER BY id DESC",
    row.patient_id,
  );
  res.json({ ...view(row), messages: messagesOf(row.id), timeline });
});

app.post('/api/doctor/reports/:id/review', auth('doctor'), (req, res) => {
  const { changes } = run(
    "UPDATE assessments SET doctor_note = ?, reviewed_at = ? WHERE id = ? AND status = 'completed'",
    text(req.body?.note, 2000), now(), Number(req.params.id) || 0,
  );
  if (!changes) throw new HttpError(404, 'Report not found.');
  res.json({ ok: true });
});

app.use('/api', () => {
  throw new HttpError(404, 'Not found.');
});

// ---------- React build ----------

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile('index.html', { root: dist }) : next()));
}

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
});
