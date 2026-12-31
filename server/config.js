'use strict';

const path = require('path');
const crypto = require('crypto');

function loadConfig(overrides = {}) {
  const env = process.env;
  const nodeEnv = overrides.nodeEnv || env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  let sessionSecret = overrides.sessionSecret || env.SESSION_SECRET || '';
  if (isProd && (!sessionSecret || sessionSecret.length < 32)) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters in production.');
  }
  if (!sessionSecret) {
    // Ephemeral per-process secret for local dev/test when SESSION_SECRET is unset.
    sessionSecret = crypto.randomBytes(32).toString('hex');
  }

  const port = Number(overrides.port ?? env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${overrides.port ?? env.PORT}`);
  }

  const dbPath = overrides.dbPath || env.DB_PATH || path.resolve(__dirname, '..', 'data', 'safestep.db');

  return Object.freeze({
    nodeEnv,
    isProd,
    host: overrides.host || env.HOST || '127.0.0.1',
    port,
    dbPath,
    sessionSecret,
    sessionTtlMs: 1000 * 60 * 60 * 12, // 12 hours
    maxBodyBytes: 32 * 1024, // 32 KiB JSON limit
    cookieName: 'safestep_sid'
  });
}

module.exports = { loadConfig };
