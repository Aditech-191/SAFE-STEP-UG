'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const Engine = require('../safety-engine.js');
const { loadConfig } = require('./config.js');
const { openDatabase, writeAuditLog } = require('./db.js');
const {
  hashPassword,
  verifyPassword,
  signSessionId,
  createSession,
  getAuthenticatedSession,
  buildSessionCookie,
  createRateLimiter,
  verifyCsrfAndOrigin
} = require('./auth.js');

const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
});

const STATIC_ALLOWLIST = new Set([
  '/index.html',
  '/style.css',
  '/safety-engine.js',
  '/app.js',
  '/bear_mascot.jpg',
  '/src/api-client.js',
  '/src/shared-nav.js',
  '/src/dashboard.js',
  '/src/auth-modal.js'
]);

const CSP_HEADER =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function applySecurityHeaders(res) {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('JSON body must be an object');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch (_err) {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function computeServerSha256Hex(record) {
  const canonical = Engine.canonicalizeEvidence(record);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function generateServerIncidentId() {
  return `INC-${crypto.randomInt(100000, 1000000)}`;
}

function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const db = openDatabase(config.dbPath);

  const authRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 20 });
  const classifyRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 90 });

  const server = http.createServer(async (req, res) => {
    applySecurityHeaders(res);

    const method = (req.method || 'GET').toUpperCase();
    const rawUrl = (req.url || '/').split('?')[0];
    const clientIp = req.socket.remoteAddress || 'unknown';

    // Serve static allowlisted frontend assets
    if (!rawUrl.startsWith('/api/')) {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }
      const target = rawUrl === '/' ? '/index.html' : rawUrl;
      if (!STATIC_ALLOWLIST.has(target)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const absPath = path.join(ROOT_DIR, target.slice(1));
      const ext = path.extname(absPath).toLowerCase();
      fs.readFile(absPath, (err, data) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        if (method === 'HEAD') {
          res.end();
        } else {
          res.end(data);
        }
      });
      return;
    }

    try {
      // Health check
      if (rawUrl === '/api/health' && method === 'GET') {
        db.prepare('SELECT 1 AS ok').get();
        sendJson(res, 200, { status: 'ok', db: 'connected', mode: config.nodeEnv });
        return;
      }

      // Public classification endpoint (zero raw-message persistence)
      if (rawUrl === '/api/classify' && method === 'POST') {
        const limit = classifyRateLimit(clientIp);
        if (!limit.allowed) {
          sendJson(res, 429, { error: 'Too many requests', retryAfterSec: limit.retryAfterSec });
          return;
        }
        const body = await readJsonBody(req, config.maxBodyBytes);
        if (typeof body.text !== 'string') {
          sendJson(res, 400, { error: 'text must be a string' });
          return;
        }
        const result = Engine.classifyText(body.text, { threshold: body.threshold });
        sendJson(res, 200, result);
        return;
      }

      // Auth: Register
      if (rawUrl === '/api/auth/register' && method === 'POST') {
        const limit = authRateLimit(clientIp);
        if (!limit.allowed) {
          sendJson(res, 429, { error: 'Too many authentication attempts', retryAfterSec: limit.retryAfterSec });
          return;
        }
        const body = await readJsonBody(req, config.maxBodyBytes);
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const requestedRole = typeof body.role === 'string' ? body.role.trim() : 'child';

        if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
          sendJson(res, 400, { error: 'Username must be 3–32 characters (a-z, 0-9, _, ., -).' });
          return;
        }
        if (displayName.length < 2 || displayName.length > 60) {
          sendJson(res, 400, { error: 'Display name must be 2–60 characters.' });
          return;
        }
        if (password.length < 10 || password.length > 128) {
          sendJson(res, 400, { error: 'Password must be between 10 and 128 characters.' });
          return;
        }
        // Only allow self-registration as child or guardian (prevent privilege escalation)
        const role = requestedRole === 'guardian' ? 'guardian' : 'child';

        const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
        if (existing) {
          sendJson(res, 409, { error: 'Username is already taken.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const pwHash = hashPassword(password);
        const insertRes = db.prepare(`
          INSERT INTO users (username, display_name, role, password_hash, created_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(username, displayName, role, pwHash, nowIso);

        const userId = Number(insertRes.lastInsertRowid);
        const session = createSession(db, userId, config.sessionTtlMs);
        writeAuditLog(db, {
          actorUserId: userId,
          action: 'auth.register',
          targetType: 'user',
          targetId: String(userId),
          metadata: { role }
        });

        const cookie = buildSessionCookie(
          config.cookieName,
          signSessionId(session.sessionId, config.sessionSecret),
          config,
          req
        );
        sendJson(
          res,
          201,
          {
            user: { id: userId, username, displayName, role },
            csrfToken: session.csrfToken
          },
          { 'Set-Cookie': cookie }
        );
        return;
      }

      // Auth: Login
      if (rawUrl === '/api/auth/login' && method === 'POST') {
        const limit = authRateLimit(clientIp);
        if (!limit.allowed) {
          sendJson(res, 429, { error: 'Too many login attempts', retryAfterSec: limit.retryAfterSec });
          return;
        }
        const body = await readJsonBody(req, config.maxBodyBytes);
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        const user = db.prepare(`
          SELECT id, username, display_name, role, password_hash
          FROM users WHERE username = ?
        `).get(username);

        if (!user || !verifyPassword(password, user.password_hash)) {
          sendJson(res, 401, { error: 'Invalid username or password.' });
          return;
        }

        const session = createSession(db, user.id, config.sessionTtlMs);
        writeAuditLog(db, {
          actorUserId: user.id,
          action: 'auth.login',
          targetType: 'user',
          targetId: String(user.id)
        });

        const cookie = buildSessionCookie(
          config.cookieName,
          signSessionId(session.sessionId, config.sessionSecret),
          config,
          req
        );
        sendJson(
          res,
          200,
          {
            user: {
              id: user.id,
              username: user.username,
              displayName: user.display_name,
              role: user.role
            },
            csrfToken: session.csrfToken
          },
          { 'Set-Cookie': cookie }
        );
        return;
      }

      // Auth: Current session
      if (rawUrl === '/api/auth/me' && method === 'GET') {
        const session = getAuthenticatedSession(db, req, config);
        if (!session) {
          sendJson(res, 200, { authenticated: false, user: null, csrfToken: null });
          return;
        }
        sendJson(res, 200, {
          authenticated: true,
          user: session.user,
          csrfToken: session.csrfToken
        });
        return;
      }

      // All endpoints below require authentication
      const session = getAuthenticatedSession(db, req, config);
      if (!session) {
        sendJson(res, 401, { error: 'Authentication required.' });
        return;
      }

      // Enforce CSRF on all state-changing authenticated endpoints
      if (method !== 'GET' && method !== 'HEAD') {
        if (!verifyCsrfAndOrigin(req, session)) {
          sendJson(res, 403, { error: 'Invalid or missing CSRF token.' });
          return;
        }
      }

      // Auth: Logout
      if (rawUrl === '/api/auth/logout' && method === 'POST') {
        db.prepare('DELETE FROM sessions WHERE id = ?').run(session.sessionId);
        writeAuditLog(db, {
          actorUserId: session.user.id,
          action: 'auth.logout',
          targetType: 'session',
          targetId: session.sessionId
        });
        const clearCookie = buildSessionCookie(config.cookieName, '', config, req, true);
        sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
        return;
      }

      // Evidence Vault: List (scoped strictly to owner_user_id)
      if (rawUrl === '/api/evidence' && method === 'GET') {
        const rows = db.prepare(`
          SELECT id, incident_id, sender_label, snippet, risk_type, integrity_hash, created_at
          FROM evidence_records
          WHERE owner_user_id = ?
          ORDER BY id DESC
          LIMIT 100
        `).all(session.user.id);

        sendJson(res, 200, {
          records: rows.map((r) => ({
            id: r.id,
            incidentId: r.incident_id,
            sender: r.sender_label,
            textSnippet: r.snippet,
            riskType: r.risk_type,
            deviceIntegrityHash: r.integrity_hash,
            timestamp: r.created_at,
            storedLocation: 'Server SQLite Vault (Account-Scoped)'
          }))
        });
        return;
      }

      // Evidence Vault: Create
      if (rawUrl === '/api/evidence' && method === 'POST') {
        const body = await readJsonBody(req, config.maxBodyBytes);
        const sender = Engine.normalizeMessage(body.sender || '').slice(0, 120);
        const snippet = Engine.normalizeMessage(body.textSnippet || '');
        const riskType = Engine.normalizeMessage(body.riskType || 'Flagged Risk').slice(0, 120);

        if (!sender || !snippet) {
          sendJson(res, 400, { error: 'sender and textSnippet are required.' });
          return;
        }

        const incidentId = generateServerIncidentId();
        const timestamp = new Date().toISOString();
        const hex = computeServerSha256Hex({
          incidentId,
          timestamp,
          sender,
          textSnippet: snippet,
          riskType
        });
        const integrityHash = `SHA256:${hex}`;

        const insert = db.prepare(`
          INSERT INTO evidence_records (incident_id, owner_user_id, sender_label, snippet, risk_type, integrity_hash, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(incidentId, session.user.id, sender, snippet, riskType, integrityHash, timestamp);

        const id = Number(insert.lastInsertRowid);
        writeAuditLog(db, {
          actorUserId: session.user.id,
          action: 'evidence.create',
          targetType: 'evidence',
          targetId: incidentId
        });

        sendJson(res, 201, {
          record: {
            id,
            incidentId,
            sender,
            textSnippet: snippet,
            riskType,
            deviceIntegrityHash: integrityHash,
            timestamp,
            storedLocation: 'Server SQLite Vault (Account-Scoped)'
          }
        });
        return;
      }

      // Evidence Vault: Verify Seal
      const verifyMatch = rawUrl.match(/^\/api\/evidence\/(INC-\d{6})\/verify$/);
      if (verifyMatch && method === 'POST') {
        const incidentId = verifyMatch[1];
        const row = db.prepare(`
          SELECT id, incident_id, sender_label, snippet, risk_type, integrity_hash, created_at
          FROM evidence_records
          WHERE incident_id = ? AND owner_user_id = ?
        `).get(incidentId, session.user.id);

        if (!row) {
          sendJson(res, 404, { error: 'Evidence record not found.' });
          return;
        }

        const actualHex = computeServerSha256Hex({
          incidentId: row.incident_id,
          timestamp: row.created_at,
          sender: row.sender_label,
          textSnippet: row.snippet,
          riskType: row.risk_type
        });
        const actualHash = `SHA256:${actualHex}`;
        const status = row.integrity_hash === actualHash ? 'verified' : 'tampered';

        sendJson(res, 200, {
          status,
          expectedHash: row.integrity_hash,
          actualHash
        });
        return;
      }

      // Evidence Vault: Delete single record (owner-scoped)
      const deleteEvMatch = rawUrl.match(/^\/api\/evidence\/(INC-\d{6})$/);
      if (deleteEvMatch && method === 'DELETE') {
        const incidentId = deleteEvMatch[1];
        const del = db.prepare(`
          DELETE FROM evidence_records
          WHERE incident_id = ? AND owner_user_id = ?
        `).run(incidentId, session.user.id);

        if (del.changes === 0) {
          sendJson(res, 404, { error: 'Evidence record not found.' });
          return;
        }
        writeAuditLog(db, {
          actorUserId: session.user.id,
          action: 'evidence.delete',
          targetType: 'evidence',
          targetId: incidentId
        });
        sendJson(res, 200, { ok: true, incidentId });
        return;
      }

      // Trusted Contacts: List (owner-scoped)
      if (rawUrl === '/api/contacts' && method === 'GET') {
        const rows = db.prepare(`
          SELECT id, contact_name, relationship, channel_type, created_at
          FROM trusted_contacts
          WHERE owner_user_id = ?
          ORDER BY id ASC
        `).all(session.user.id);

        sendJson(res, 200, {
          contacts: rows.map((c) => ({
            id: c.id,
            name: c.contact_name,
            relationship: c.relationship,
            channelType: c.channel_type,
            createdAt: c.created_at
          }))
        });
        return;
      }

      // Trusted Contacts: Add
      if (rawUrl === '/api/contacts' && method === 'POST') {
        const body = await readJsonBody(req, config.maxBodyBytes);
        const contactName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
        const relationship = typeof body.relationship === 'string' ? body.relationship.trim().slice(0, 80) : '';
        const channelType = ['guardian', 'counselor', 'helpline'].includes(body.channelType)
          ? body.channelType
          : 'guardian';

        if (contactName.length < 2 || relationship.length < 2) {
          sendJson(res, 400, { error: 'Contact name and relationship are required (min 2 chars).' });
          return;
        }

        const nowIso = new Date().toISOString();
        const insert = db.prepare(`
          INSERT INTO trusted_contacts (owner_user_id, contact_name, relationship, channel_type, created_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(session.user.id, contactName, relationship, channelType, nowIso);

        const id = Number(insert.lastInsertRowid);
        writeAuditLog(db, {
          actorUserId: session.user.id,
          action: 'contact.create',
          targetType: 'trusted_contact',
          targetId: String(id)
        });

        sendJson(res, 201, {
          contact: { id, name: contactName, relationship, channelType, createdAt: nowIso }
        });
        return;
      }

      // Trusted Contacts: Delete (owner-scoped)
      const deleteContactMatch = rawUrl.match(/^\/api\/contacts\/(\d+)$/);
      if (deleteContactMatch && method === 'DELETE') {
        const contactId = Number(deleteContactMatch[1]);
        const del = db.prepare(`
          DELETE FROM trusted_contacts
          WHERE id = ? AND owner_user_id = ?
        `).run(contactId, session.user.id);

        if (del.changes === 0) {
          sendJson(res, 404, { error: 'Trusted contact not found.' });
          return;
        }
        writeAuditLog(db, {
          actorUserId: session.user.id,
          action: 'contact.delete',
          targetType: 'trusted_contact',
          targetId: String(contactId)
        });
        sendJson(res, 200, { ok: true, id: contactId });
        return;
      }

      // Escalations: List (owner-scoped)
      if (rawUrl === '/api/escalations' && method === 'GET') {
        const rows = db.prepare(`
          SELECT e.id, e.contact_id, c.contact_name, e.snippet, e.child_note, e.status, e.created_at
          FROM escalation_requests e
          JOIN trusted_contacts c ON c.id = e.contact_id
          WHERE e.owner_user_id = ?
          ORDER BY e.id DESC
          LIMIT 50
        `).all(session.user.id);

        sendJson(res, 200, {
          escalations: rows.map((r) => ({
            id: r.id,
            contactId: r.contact_id,
            contactName: r.contact_name,
            snippet: r.snippet,
            childNote: r.child_note,
            status: r.status,
            createdAt: r.created_at
          }))
        });
        return;
      }

      // Escalations: Create (requires owned contact + explicit snippet)
      if (rawUrl === '/api/escalations' && method === 'POST') {
        const body = await readJsonBody(req, config.maxBodyBytes);
        const contactId = Number(body.contactId);
        const snippet = Engine.normalizeMessage(body.snippet || '');
        const childNote = Engine.normalizeMessage(body.childNote || '').slice(0, 200);

        if (!Number.isInteger(contactId) || contactId <= 0 || !snippet) {
          sendJson(res, 400, { error: 'Valid contactId and snippet are required.' });
          return;
        }

        const contact = db.prepare(`
          SELECT id, contact_name FROM trusted_contacts
          WHERE id = ? AND owner_user_id = ?
        `).get(contactId, session.user.id);

        if (!contact) {
          sendJson(res, 404, { error: 'Trusted contact not found for this account.' });
          return;
        }

        let evidenceDbId = null;
        if (typeof body.incidentId === 'string' && /^INC-\d{6}$/.test(body.incidentId)) {
          const ev = db.prepare(`
            SELECT id FROM evidence_records WHERE incident_id = ? AND owner_user_id = ?
          `).get(body.incidentId, session.user.id);
          if (ev) evidenceDbId = ev.id;
        }

        const nowIso = new Date().toISOString();
        const insert = db.prepare(`
          INSERT INTO escalation_requests (owner_user_id, contact_id, evidence_id, snippet, child_note, status, created_at)
          VALUES (?, ?, ?, ?, ?, 'pending_review', ?)
        `).run(session.user.id, contact.id, evidenceDbId, snippet, childNote, nowIso);

        const id = Number(insert.lastInsertRowid);
        writeAuditLog(db, {
          actorUserId: session.user.id,
          action: 'escalation.create',
          targetType: 'escalation',
          targetId: String(id),
          metadata: { contactId: contact.id, status: 'pending_review' }
        });

        sendJson(res, 201, {
          escalation: {
            id,
            contactId: contact.id,
            contactName: contact.contact_name,
            snippet,
            childNote,
            status: 'pending_review',
            createdAt: nowIso
          },
          deliveryNotice: 'Saved in account queue (pending_review). No external SMS/email gateway is configured.'
        });
        return;
      }

      // Audit logs (scoped to current user)
      if (rawUrl === '/api/audit' && method === 'GET') {
        const rows = db.prepare(`
          SELECT id, action, target_type, target_id, created_at
          FROM audit_logs
          WHERE actor_user_id = ?
          ORDER BY id DESC
          LIMIT 50
        `).all(session.user.id);
        sendJson(res, 200, { logs: rows });
        return;
      }

      sendJson(res, 404, { error: 'API endpoint not found.' });
    } catch (err) {
      const status = err.statusCode || 500;
      const message = status >= 500 ? 'Internal server error.' : err.message;
      sendJson(res, status, { error: message });
    }
  });

  return {
    server,
    db,
    config,
    close() {
      return new Promise((resolve) => {
        server.close(() => {
          try {
            db.close();
          } catch (_e) {
            // ignore
          }
          resolve();
        });
      });
    }
  };
}

module.exports = { createApp };
