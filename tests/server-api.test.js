'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server/app.js');
const { loadConfig } = require('../server/config.js');

async function startTestServer() {
  const app = createApp({
    nodeEnv: 'test',
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    sessionSecret: 'test-secret-with-at-least-32-characters-0001'
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const addr = app.server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { app, baseUrl };
}

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('production config rejects missing or short SESSION_SECRET', () => {
  assert.throws(
    () => loadConfig({ nodeEnv: 'production', sessionSecret: '' }),
    /SESSION_SECRET/
  );
  assert.throws(
    () => loadConfig({ nodeEnv: 'production', sessionSecret: 'short' }),
    /SESSION_SECRET/
  );
});

test('health check, security headers, and static asset allowlist', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.match(health.headers.get('content-security-policy') || '', /connect-src 'self'/);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    const body = await health.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.db, 'connected');

    const blocked = await fetch(`${baseUrl}/server/config.js`);
    assert.equal(blocked.status, 404);
  } finally {
    await app.close();
  }
});

test('auth registration, privilege-escalation guard, login, CSRF, IDOR, and audit trail', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    // 1. Unauthenticated requests blocked
    const unauthEv = await fetch(`${baseUrl}/api/evidence`);
    assert.equal(unauthEv.status, 401);

    // 2. Weak password rejected
    const weakReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'child_a', displayName: 'Child A', password: 'short' })
    });
    assert.equal(weakReg.status, 400);

    // 3. Register User A (attempting role: 'admin' must downgrade to 'child')
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'child_a',
        displayName: 'Child A',
        password: 'StrongPassword#2026',
        role: 'admin'
      })
    });
    assert.equal(regA.status, 201);
    const cookieA = extractCookie(regA);
    assert.ok(cookieA.startsWith('safestep_sid='));
    const dataA = await regA.json();
    assert.equal(dataA.user.role, 'child');
    assert.ok(dataA.csrfToken);

    // 4. CSRF check: missing X-CSRF-Token returns 403
    const noCsrf = await fetch(`${baseUrl}/api/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ sender: 'Peer', textSnippet: 'Hurtful test', riskType: 'Bullying' })
    });
    assert.equal(noCsrf.status, 403);

    // 5. Create evidence with valid CSRF token
    const createEv = await fetch(`${baseUrl}/api/evidence`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken
      },
      body: JSON.stringify({
        sender: 'Classmate',
        textSnippet: 'You are useless.',
        riskType: 'Bullying Concern'
      })
    });
    assert.equal(createEv.status, 201);
    const createdEv = await createEv.json();
    assert.match(createdEv.record.incidentId, /^INC-\d{6}$/);
    assert.match(createdEv.record.deviceIntegrityHash, /^SHA256:[0-9a-f]{64}$/);

    // 6. Verify seal
    const verifyRes = await fetch(`${baseUrl}/api/evidence/${createdEv.record.incidentId}/verify`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'X-CSRF-Token': dataA.csrfToken }
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.equal(verifyBody.status, 'verified');

    // 7. Register User B and verify IDOR isolation
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'child_b',
        displayName: 'Child B',
        password: 'AnotherStrongPass#2026'
      })
    });
    assert.equal(regB.status, 201);
    const cookieB = extractCookie(regB);
    const dataB = await regB.json();

    const listB = await fetch(`${baseUrl}/api/evidence`, { headers: { Cookie: cookieB } });
    assert.equal(listB.status, 200);
    assert.equal((await listB.json()).records.length, 0);

    const idorDelete = await fetch(`${baseUrl}/api/evidence/${createdEv.record.incidentId}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB, 'X-CSRF-Token': dataB.csrfToken }
    });
    assert.equal(idorDelete.status, 404);

    // 8. Trusted contact + escalation queue
    const contactRes = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken
      },
      body: JSON.stringify({
        name: 'Aunt Sarah',
        relationship: 'Designated Guardian',
        channelType: 'guardian'
      })
    });
    assert.equal(contactRes.status, 201);
    const contactData = await contactRes.json();

    const escRes = await fetch(`${baseUrl}/api/escalations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken
      },
      body: JSON.stringify({
        contactId: contactData.contact.id,
        incidentId: createdEv.record.incidentId,
        snippet: 'You are useless.',
        childNote: 'Please help me check this.'
      })
    });
    assert.equal(escRes.status, 201);
    const escData = await escRes.json();
    assert.equal(escData.escalation.status, 'pending_review');

    // 9. Audit log contains user A's sensitive actions
    const auditRes = await fetch(`${baseUrl}/api/audit`, { headers: { Cookie: cookieA } });
    assert.equal(auditRes.status, 200);
    const auditData = await auditRes.json();
    const actions = auditData.logs.map((l) => l.action);
    assert.ok(actions.includes('auth.register'));
    assert.ok(actions.includes('evidence.create'));
    assert.ok(actions.includes('contact.create'));
    assert.ok(actions.includes('escalation.create'));

    // 10. Wrong password login fails, right password succeeds
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'child_a', password: 'WrongPassword123' })
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'child_a', password: 'StrongPassword#2026' })
    });
    assert.equal(goodLogin.status, 200);
  } finally {
    await app.close();
  }
});

test('POST /api/classify validates input and classifies text accurately', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    const bad = await fetch(`${baseUrl}/api/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 12345 })
    });
    assert.equal(bad.status, 400);

    const res = await fetch(`${baseUrl}/api/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: "If you don't send 20,000 UGX on Airtel Money I will tell the whole school.",
        threshold: 0.95
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.riskLevel, 'danger');
    assert.equal(data.triggered, true);
  } finally {
    await app.close();
  }
});
