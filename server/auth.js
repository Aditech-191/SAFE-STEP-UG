'use strict';

const crypto = require('crypto');

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_COST, r: 8, p: 1 });
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  const expected = Buffer.from(hexDigest, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length, { N: SCRYPT_COST, r: 8, p: 1 });
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function signSessionId(sessionId, secret) {
  const mac = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  return `${sessionId}.${mac}`;
}

function verifySignedSessionCookie(cookieValue, secret) {
  if (typeof cookieValue !== 'string') return null;
  const dotIdx = cookieValue.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = cookieValue.slice(0, dotIdx);
  const providedMac = cookieValue.slice(dotIdx + 1);
  if (!/^[0-9a-f]{32,64}$/.test(sessionId) || !/^[0-9a-f]{64}$/.test(providedMac)) {
    return null;
  }
  const expectedMac = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  const a = Buffer.from(providedMac, 'hex');
  const b = Buffer.from(expectedMac, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return sessionId;
}

function parseCookies(cookieHeader) {
  const out = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch (_err) {
      out[key] = val;
    }
  }
  return out;
}

function createSession(db, userId, ttlMs) {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + ttlMs;
  const nowIso = new Date().toISOString();

  // Prune expired sessions opportunistically
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

  db.prepare(`
    INSERT INTO sessions (id, user_id, csrf_token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(sessionId, userId, csrfToken, expiresAt, nowIso);

  return { sessionId, csrfToken, expiresAt };
}

function getAuthenticatedSession(db, req, config) {
  const cookies = parseCookies(req.headers.cookie);
  const rawCookie = cookies[config.cookieName];
  const sessionId = verifySignedSessionCookie(rawCookie, config.sessionSecret);
  if (!sessionId) return null;

  const row = db.prepare(`
    SELECT s.id AS session_id, s.csrf_token, s.expires_at,
           u.id AS user_id, u.username, u.display_name, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).get(sessionId);

  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return null;
  }

  return {
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    user: {
      id: row.user_id,
      username: row.username,
      displayName: row.display_name,
      role: row.role
    }
  };
}

function buildSessionCookie(cookieName, signedValue, config, req, clear = false) {
  const parts = [
    `${cookieName}=${clear ? '' : encodeURIComponent(signedValue)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ];
  const isHttps = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  if (config.isProd && isHttps) {
    parts.push('Secure');
  }
  if (clear) {
    parts.push('Max-Age=0');
  } else {
    parts.push(`Max-Age=${Math.floor(config.sessionTtlMs / 1000)}`);
  }
  return parts.join('; ');
}

function createRateLimiter({ windowMs, maxRequests }) {
  const hits = new Map();
  return function checkRateLimit(key) {
    const now = Date.now();
    const record = hits.get(key);
    if (!record || record.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: maxRequests - 1 };
    }
    if (record.count >= maxRequests) {
      return { allowed: false, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
    }
    record.count += 1;
    return { allowed: true, remaining: maxRequests - record.count };
  };
}

function verifyCsrfAndOrigin(req, session) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (host && originHost !== host) {
        return false;
      }
    } catch (_err) {
      return false;
    }
  }
  const token = req.headers['x-csrf-token'];
  if (typeof token !== 'string' || !session || typeof session.csrfToken !== 'string') {
    return false;
  }
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(session.csrfToken, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  hashPassword,
  verifyPassword,
  signSessionId,
  verifySignedSessionCookie,
  createSession,
  getAuthenticatedSession,
  buildSessionCookie,
  createRateLimiter,
  verifyCsrfAndOrigin
};
