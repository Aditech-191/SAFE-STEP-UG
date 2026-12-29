'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../safety-engine.js');

test('all 5 scenarios have valid required schema fields', () => {
  const keys = Object.keys(Engine.SCENARIOS);
  assert.deepEqual(keys, ['disagreement', 'bullying', 'coercion', 'sexual', 'image']);
  for (const key of keys) {
    const s = Engine.SCENARIOS[key];
    assert.equal(s.id, key);
    assert.ok(s.sender.length > 0);
    assert.ok(s.avatarInitials.length >= 2);
    assert.ok(Array.isArray(s.messages) && s.messages.length > 0);
    assert.ok(['safe', 'warn', 'danger'].includes(s.status));
    assert.ok(Array.isArray(s.tokens) && s.tokens.length > 0);
  }
});

test('escapeHtml neutralizes HTML and quote injection vectors', () => {
  const payload = `<img src=x onerror="alert('xss')">&`;
  assert.equal(
    Engine.escapeHtml(payload),
    '&lt;img src=x onerror=&quot;alert(&#039;xss&#039;)&quot;&gt;&amp;'
  );
  assert.equal(Engine.escapeHtml(null), '');
  assert.equal(Engine.escapeHtml(undefined), '');
});

test('classifyText handles empty, overly long, and benign messages safely', () => {
  const empty = Engine.classifyText('   ');
  assert.equal(empty.riskLevel, 'safe');
  assert.equal(empty.triggered, false);

  const longInput = 'hello '.repeat(200);
  const longResult = Engine.classifyText(longInput);
  assert.ok(longResult.text.length <= Engine.MAX_MESSAGE_LENGTH);
  assert.equal(longResult.riskLevel, 'safe');

  const debate = Engine.classifyText("Hey, why didn't you pass the ball yesterday?");
  assert.equal(debate.riskLevel, 'safe');
  assert.equal(debate.triggered, false);
});

test('classifyText detects bullying, extortion, and sexual solicitation', () => {
  const bullying = Engine.classifyText("Everyone thinks you're useless and no one wants you here.");
  assert.equal(bullying.riskLevel, 'warn');
  assert.equal(bullying.triggered, true);

  const extortion = Engine.classifyText("If you don't send 20,000 UGX on Airtel Money I'll tell the whole school.");
  assert.equal(extortion.riskLevel, 'danger');
  assert.equal(extortion.triggered, true);

  const sexual = Engine.classifyText("Take a picture with no clothes on and keep this a secret, don't tell your mom.");
  assert.equal(sexual.riskLevel, 'danger');
  assert.equal(sexual.triggered, true);
});

test('sensitivity threshold suppresses mild single insult but NEVER suppresses severe risks', () => {
  const mild = 'You are useless.';
  const sensitive = Engine.classifyText(mild, { threshold: 0.50 });
  const conservative = Engine.classifyText(mild, { threshold: 0.95 });
  assert.equal(sensitive.triggered, true);
  assert.equal(conservative.triggered, false);
  assert.equal(conservative.suppressedByThreshold, true);

  const severe = Engine.classifyText("Send a picture with no clothes and don't tell your mom", { threshold: 0.95 });
  assert.equal(severe.riskLevel, 'danger');
  assert.equal(severe.triggered, true);
  assert.equal(severe.suppressedByThreshold, false);
});

test('Luganda dialect benchmarks include explicit evaluation disclaimer', () => {
  const safeLg = Engine.classifyText(Engine.DIALECT_SAMPLES['luganda-safe'].text);
  assert.equal(safeLg.riskLevel, 'safe');
  assert.equal(safeLg.isBenchmark, true);
  assert.ok(safeLg.disclaimer && safeLg.disclaimer.includes('Native-speaker'));

  const bullyLg = Engine.classifyText(Engine.DIALECT_SAMPLES['luganda-bully'].text);
  assert.equal(bullyLg.riskLevel, 'warn');
  assert.equal(bullyLg.triggered, true);

  const threatLg = Engine.classifyText(Engine.DIALECT_SAMPLES['luganda-threat'].text);
  assert.equal(threatLg.riskLevel, 'danger');
  assert.equal(threatLg.triggered, true);
});

test('Web Crypto SHA-256 hashing is deterministic and detects tampering', async () => {
  const record = await Engine.createEvidenceRecord({
    incidentId: 'INC-123456',
    timestamp: '2026-10-06T09:42:15.000Z',
    sender: 'Alex M. (Classmate)',
    textSnippet: 'Test synthetic bullying snippet.',
    riskType: 'Bullying Concern'
  });

  assert.match(record.deviceIntegrityHash, /^SHA256:[0-9a-f]{64}$/);
  assert.equal(Engine.validateEvidenceRecord(record), true);

  const okCheck = await Engine.verifyEvidenceIntegrity(record);
  assert.equal(okCheck.status, 'verified');

  const tampered = { ...record, textSnippet: 'Modified snippet!' };
  const badCheck = await Engine.verifyEvidenceIntegrity(tampered);
  assert.equal(badCheck.status, 'tampered');
});

test('validateEvidenceRecord rejects malformed or tampered storage records', () => {
  assert.equal(Engine.validateEvidenceRecord(null), false);
  assert.equal(Engine.validateEvidenceRecord({}), false);
  assert.equal(
    Engine.validateEvidenceRecord({
      incidentId: 'BAD-ID',
      timestamp: '2026-10-06T09:42:15.000Z',
      sender: 'Alex',
      textSnippet: 'Test',
      riskType: 'Warn',
      storedLocation: 'Local',
      deviceIntegrityHash: 'SHA256:' + 'a'.repeat(64)
    }),
    false
  );
  assert.equal(
    Engine.validateEvidenceRecord({
      incidentId: 'INC-123456',
      timestamp: 'not-a-date',
      sender: 'Alex',
      textSnippet: 'Test',
      riskType: 'Warn',
      storedLocation: 'Local',
      deviceIntegrityHash: 'SHA256:' + 'a'.repeat(64)
    }),
    false
  );
  assert.equal(
    Engine.validateEvidenceRecord({
      incidentId: 'INC-123456',
      timestamp: '2026-10-06T09:42:15.000Z',
      sender: 'Alex',
      textSnippet: 'Test',
      riskType: 'Warn',
      storedLocation: 'Local',
      deviceIntegrityHash: 'MD5:fake'
    }),
    false
  );
});

test('generateIncidentId produces valid INC-XXXXXX identifiers', () => {
  for (let i = 0; i < 20; i += 1) {
    assert.match(Engine.generateIncidentId(), /^INC-[1-9]\d{5}$/);
  }
});

test('sanitizeThreshold clamps out-of-range and non-numeric inputs', () => {
  assert.equal(Engine.sanitizeThreshold(0.1), Engine.MIN_THRESHOLD);
  assert.equal(Engine.sanitizeThreshold(2.0), Engine.MAX_THRESHOLD);
  assert.equal(Engine.sanitizeThreshold('bad'), Engine.DEFAULT_THRESHOLD);
  assert.equal(Engine.sanitizeThreshold(0.8), 0.8);
});
