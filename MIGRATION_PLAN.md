# MIGRATION_PLAN.md

Last updated: 2026-12-31

## Guiding Principles
1. **Evolve, don't discard:** Preserve the Calm Sanctuary UI, `safety-engine.js`, strict CSP, and existing static verification contracts while migrating into modular production layers.
2. **No fake integrations:** Every persisted record, auth check, and escalation state must be real. Where external telecom/SMS gateways are not connected, state explicitly that requests are queued in the database (`pending_review`) rather than claiming a message was delivered externally.
3. **Small, tested phases:** Every phase must pass `npm run check` and `npm test` before moving to the next.

---

## Phase 0: Architecture Audit & P0 Backend/Security Foundation
- **Deliverables:**
  - `ARCHITECTURE_AUDIT.md` & `MIGRATION_PLAN.md`.
  - `server/config.js`: Centralized config, `NODE_ENV=production` secret enforcement.
  - `server/db.js`: `node:sqlite` schema & migrations (`users`, `sessions`, `trusted_contacts`, `evidence_records`, `escalation_requests`, `audit_logs`).
  - `server/auth.js`: `scrypt` password hashing, `HttpOnly` session cookies, CSRF token verification, IP rate limiter, RBAC helpers.
  - `server/app.js`: HTTP API + static asset server with strict security headers (`connect-src 'self'`).
- **Verification:** API integration & security tests (auth, CSRF rejection, IDOR prevention, SQLite persistence, evidence SHA-256 verification, `/api/health`).

## Phase 1: Frontend Migration — Shared Navigation & Dashboard Shell
- **Deliverables:**
  - Extract shared navigation & auth status controller into `src/shared-nav.js` and API client into `src/api-client.js`.
  - Update `index.html` and `style.css` to support real account state (`Sign In / Register`, `Sign Out`, current user role badge) alongside the existing left rail, mobile bottom nav, and top app bar.
  - Update `UI_UX_PROGRESS.md`.
- **Verification:** `npm run check`, unit tests, and server route checks.

## Phase 2: Frontend Migration — Dashboard, Real Evidence Vault & Escalation Workflows
- **Deliverables:**
  - Extract dashboard & workflow controller into `src/dashboard.js` and auth/contact modal controller into `src/auth-modal.js`.
  - Connect **Save Local/Account Evidence**, **Verify Seal**, **Delete**, and **Trusted Adult Escalation** to real `/api/evidence`, `/api/contacts`, and `/api/escalations` endpoints when signed in, with transparent session-only fallback when signed out.
  - Allow users to manage real trusted contacts (`POST /api/contacts`, `DELETE /api/contacts/:id`) instead of relying solely on hardcoded demo contacts.
  - Update `UI_UX_PROGRESS.md`, `SECURITY_FINDINGS.md`, `ENGINEERING_PROGRESS.md`, and `TEST_RESULTS.md`.
- **Verification:** Full `npm run verify` (static checks + unit tests + API/security integration tests).

## Phase 3: Production Deployment & Future Multi-Instance Readiness
- **Deliverables:**
  - `Dockerfile` (Ubuntu 24.04 / Node 22+ non-root container) and `docker-compose.yml` for local parity.
  - Update `vercel.json` CSP and `.vercelignore` for clean deployment boundaries.
- **Future (Requires External Provisioning):** Managed PostgreSQL + Prisma/Kysely, external SMS/helpline webhook integration with partner credentials, and Playwright browser E2E in CI.
