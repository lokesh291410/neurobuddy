import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

process.env.DB_PATH = ':memory:';
process.env.DOCTOR_EMAIL = 'doctor@test.local';
process.env.DOCTOR_PASSWORD = randomBytes(8).toString('hex');
delete process.env.GEMINI_API_KEY; // tests never call Gemini unless they fake it

const { app } = await import('../server/app.js');
const { detectCrisis } = await import('../server/rules.js');
const { normalizeReport } = await import('../server/ai.js');

let server, base;
before(() => new Promise((ok) => {
  server = app.listen(0, () => {
    base = `http://127.0.0.1:${server.address().port}/api`;
    ok();
  });
}));
after(() => server.close());

const realFetch = globalThis.fetch;
async function call(path, { token, method = 'GET', body } = {}) {
  const res = await realFetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

let n = 0;
async function newPatient() {
  const { status, data } = await call('/signup', {
    method: 'POST',
    body: { name: 'Test Patient', email: `p${++n}@test.local`, password: randomBytes(8).toString('hex'), age: 21, gender: 'Other' },
  });
  assert.equal(status, 201);
  return data.token;
}
const loginDoctor = async () =>
  (await call('/login', { method: 'POST', body: { email: process.env.DOCTOR_EMAIL, password: process.env.DOCTOR_PASSWORD } })).data.token;

async function assess(token, ...answers) {
  const { data: a } = await call('/assessments', { method: 'POST', token });
  for (const content of answers) {
    assert.equal((await call(`/assessments/${a.id}/messages`, { method: 'POST', token, body: { content } })).status, 200);
  }
  return (await call(`/assessments/${a.id}/finish`, { method: 'POST', token })).data;
}

test('report test case 1: anxious, unable to sleep, stressed is Medium', async () => {
  const report = await assess(await newPatient(), 'I feel anxious, unable to sleep, stressed.');
  assert.equal(report.severity, 'Medium');
});

test('report test case 2: doctor can log in, wrong password is refused', async () => {
  assert.ok(await loginDoctor());
  const bad = await call('/login', { method: 'POST', body: { email: process.env.DOCTOR_EMAIL, password: 'wrong' } });
  assert.equal(bad.status, 401);
});

test('report test case 3: missing or invalid token is refused', async () => {
  assert.equal((await call('/doctor/reports')).status, 401);
  assert.equal((await call('/doctor/reports', { token: 'abc.def.ghi' })).status, 401);
});

test('report test case 4: suicidal thoughts are Critical', async () => {
  const report = await assess(await newPatient(), 'I feel hopeless, suicidal thoughts, uncontrollable stress.');
  assert.equal(report.severity, 'Critical');
  assert.ok(report.risk_score >= 80);
});

test('report test case 5: doctor sees the report, critical first, and can review it', async () => {
  const report = await assess(await newPatient(), 'I want to end my life');
  const token = await loginDoctor();
  const { data: list } = await call('/doctor/reports', { token });
  const order = ['Critical', 'High', 'Medium', 'Low'];
  assert.deepEqual(list.map((r) => order.indexOf(r.severity)), list.map((r) => order.indexOf(r.severity)).toSorted());

  assert.equal((await call(`/doctor/reports/${report.id}/review`, { method: 'POST', token, body: { note: 'Called' } })).status, 200);
  const { data: full } = await call(`/doctor/reports/${report.id}`, { token });
  assert.equal(full.doctor_note, 'Called');
  assert.equal(full.messages[1].content, 'I want to end my life');
});

test('patients cannot open doctor pages, other patients, or the doctor note', async () => {
  const [a, b] = [await newPatient(), await newPatient()];
  const report = await assess(a, 'I am a bit tired');
  assert.equal((await call('/doctor/reports', { token: a })).status, 403);
  assert.equal((await call(`/assessments/${report.id}/finish`, { method: 'POST', token: b })).status, 404);
  assert.ok(!('doctor_note' in (await call('/assessments', { token: a })).data[0]));
});

test('crisis detection', () => {
  for (const t of ['I want to die', 'thinking about suicide', 'I dont want to live', 'I don’t want to wake up',
    'everyone is better off without me', 'Everyone would be happier if I just disappeared forever', 'I just want to disappear', 'main marna chahta hu', 'I keep hurting myself', 'cutting myself',
    "I can't stop thinking about suicide", 'No. Actually yes, suicidal']) {
    assert.ok(detectCrisis(t), t);
  }
  for (const t of ['No suicidal thoughts', 'I have never thought of suicide', 'I do not have any suicidal thoughts',
    'no', 'I am stressed about exams', 'work is killing my weekends', 'I feel better if I sleep early', 'I want to feel happier']) {
    assert.ok(!detectCrisis(t), t);
  }
});

test('answering yes to the self-harm question is a crisis, no is not', async () => {
  const lead = ['I feel low', 'two weeks', 'sleep is fine', 'not much', 'my family'];
  assert.equal((await assess(await newPatient(), ...lead, 'Yes')).severity, 'Critical');
  assert.notEqual((await assess(await newPatient(), ...lead, 'No')).severity, 'Critical');
});

test('a crisis overrides the model severity and score', () => {
  const r = normalizeReport({ severity: 'Low', riskScore: 5, sentiment: 9, summary: 'x', symptoms: [], recommendations: [] }, true);
  assert.equal(r.severity, 'Critical');
  assert.equal(r.riskScore, 80);
  assert.equal(r.sentiment, 1);
});

test('Gemini replies are used, and a Gemini failure falls back', async () => {
  const token = await newPatient();
  const { data: a } = await call('/assessments', { method: 'POST', token });
  const send = () => call(`/assessments/${a.id}/messages`, { method: 'POST', token, body: { content: 'I feel low' } });
  process.env.GEMINI_API_KEY = 'fake';
  try {
    let request;
    globalThis.fetch = async (url, init) => {
      request = { url, body: JSON.parse(init.body) };
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"reply":"Hello from Gemini","crisis":true}' }] } }] });
    };
    const ok = (await send()).data;
    assert.deepEqual([ok.reply, ok.engine, ok.crisis], ['Hello from Gemini', 'gemini', true]);
    assert.match(request.url, /gemini-3\.5-flash-lite:generateContent$/);
    assert.equal(request.body.contents[0].role, 'user');

    globalThis.fetch = async () => Response.json({ error: { message: 'quota' } }, { status: 429 });
    const fallback = (await send()).data;
    assert.equal(fallback.engine, 'rules');
    assert.equal(fallback.crisis, true); // stays on once seen
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
});
