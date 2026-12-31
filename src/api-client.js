/* ==========================================================================
   SafeStep UG — Same-Origin API Client
   Communicates strictly with same-origin /api/* endpoints (CSP connect-src 'self').
   ========================================================================== */
(function (root) {
  'use strict';

  let csrfToken = null;
  let backendAvailable = false;

  function setCsrfToken(token) {
    csrfToken = typeof token === 'string' && token.length > 0 ? token : null;
  }

  function isBackendAvailable() {
    return backendAvailable;
  }

  async function request(path, options = {}) {
    if (window.location && window.location.protocol === 'file:') {
      throw new Error('Backend API requires HTTP server (npm start).');
    }

    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (method !== 'GET' && method !== 'HEAD' && csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }

    const res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await res.json() : null;

    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    backendAvailable = true;
    return data;
  }

  async function checkHealth() {
    try {
      const data = await request('/api/health');
      backendAvailable = Boolean(data && data.status === 'ok');
      return data;
    } catch (_err) {
      backendAvailable = false;
      return null;
    }
  }

  async function getMe() {
    const data = await request('/api/auth/me');
    setCsrfToken(data.csrfToken);
    return data;
  }

  async function register(payload) {
    const data = await request('/api/auth/register', { method: 'POST', body: payload });
    setCsrfToken(data.csrfToken);
    return data;
  }

  async function login(payload) {
    const data = await request('/api/auth/login', { method: 'POST', body: payload });
    setCsrfToken(data.csrfToken);
    return data;
  }

  async function logout() {
    const data = await request('/api/auth/logout', { method: 'POST' });
    setCsrfToken(null);
    return data;
  }

  function classify(text, threshold) {
    return request('/api/classify', { method: 'POST', body: { text, threshold } });
  }

  function listEvidence() {
    return request('/api/evidence');
  }

  function createEvidence(payload) {
    return request('/api/evidence', { method: 'POST', body: payload });
  }

  function verifyEvidence(incidentId) {
    return request(`/api/evidence/${encodeURIComponent(incidentId)}/verify`, { method: 'POST' });
  }

  function deleteEvidence(incidentId) {
    return request(`/api/evidence/${encodeURIComponent(incidentId)}`, { method: 'DELETE' });
  }

  function listContacts() {
    return request('/api/contacts');
  }

  function createContact(payload) {
    return request('/api/contacts', { method: 'POST', body: payload });
  }

  function deleteContact(contactId) {
    return request(`/api/contacts/${encodeURIComponent(String(contactId))}`, { method: 'DELETE' });
  }

  function listEscalations() {
    return request('/api/escalations');
  }

  function createEscalation(payload) {
    return request('/api/escalations', { method: 'POST', body: payload });
  }

  function listAudit() {
    return request('/api/audit');
  }

  root.SafeStepApi = Object.freeze({
    isBackendAvailable,
    setCsrfToken,
    checkHealth,
    getMe,
    register,
    login,
    logout,
    classify,
    listEvidence,
    createEvidence,
    verifyEvidence,
    deleteEvidence,
    listContacts,
    createContact,
    deleteContact,
    listEscalations,
    createEscalation,
    listAudit
  });
})(window);
