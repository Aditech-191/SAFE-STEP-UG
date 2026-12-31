# ARCHITECTURE_AUDIT.md

Last updated: 2026-12-31

## 1. Current Baseline Inspection

Before making changes, the complete `h:\SAFE-STEP-UG` repository was audited:

| Layer | Current Implementation | Strengths | Production Gaps |
|---|---|---|---|
| **Frontend UI** | `index.html`, `style.css`, `app.js` | Calm Sanctuary dark palette, WCAG AA+ contrast, accessible `role="dialog"` modals with focus trap, zero inline scripts/styles, zero external CDNs. | Monolithic `app.js` (~1,454 lines); hardcoded demo contacts (`TRUSTED_ADULTS`) and hardcoded 6-slide pitch deck coupled into core UI; no user authentication or account-scoped state. |
| **Safety Engine** | `safety-engine.js` | Pure UMD module shared by browser & Node tests; deterministic rules; severe risk invariant; Web Crypto SHA-256 hashing & verification. | Regex/keyword heuristic only (no evaluated ML); `SCENARIOS` and `PITCH_SLIDES` bundled with core engine. |
| **Backend & DB** | `scripts/dev-server.js` (static file server only) | Allowlisted file serving, strict CSP (`connect-src 'none'`), `nosniff`, `DENY`. | No API server, no persistent database, no authentication, no server-side authorization (RBAC/IDOR protection), no audit log, no rate limiting. |
| **Storage & Privacy** | Browser `sessionStorage` | Auto-clears on tab close; strict `validateEvidenceRecord` check; zero cloud leaks. | Plaintext in browser memory; lost on tab close; cannot support real guardian/counselor review or cross-session custody. |
| **Verification & CI** | `scripts/verify.js`, `tests/safety-engine.test.js`, `.github/workflows/ci.yml` | Zero-dependency static CSP/DOM/CSS contract checks + 10 unit tests passing. | No backend API integration tests, no auth/IDOR tests, no database migration tests. |

## 2. Target Production Architecture (Grounded in Available Runtime)

- **Runtime:** Node.js `v26.14.0` (verified locally) with built-in `node:sqlite` (`DatabaseSync`), `node:crypto` (`scryptSync`, `timingSafeEqual`, `randomBytes`, `createHash`), `node:http`, and `node:test`.
- **Database:** SQLite via `node:sqlite` with WAL mode, `PRAGMA foreign_keys = ON`, and parameterized prepared statements (zero SQL injection surface), designed with relational schemas (`users`, `sessions`, `trusted_contacts`, `evidence_records`, `escalation_requests`, `audit_logs`) that map cleanly to PostgreSQL for future multi-instance scaling.
- **Security Controls:**
  - `HttpOnly; SameSite=Lax; Path=/` session cookies (`Secure` when TLS/proxy HTTPS is present).
  - `scrypt` password hashing with 16-byte random salt and constant-time comparison.
  - CSRF protection (`Origin` validation + per-session `X-CSRF-Token` header) on all state-changing routes.
  - Strict server-side ownership checks (`owner_user_id = req.user.id`) to prevent IDOR.
  - Sliding-window rate limiting on authentication and classification endpoints.
  - Strict CSP (`default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`).
- **Child Data Protection:**
  - `/api/classify` evaluates text in memory and returns the advisory signal **without persisting raw chat messages** (data minimization).
  - Evidence records are only persisted when the authenticated user explicitly chooses to save a snippet.
  - Escalation requests require explicit single-snippet confirmation and are recorded in `escalation_requests` with `status = 'pending_review'` (no fake "SMS sent" claims).
  - Sensitive operations (register, login, logout, save/delete evidence, add/delete contact, create escalation) are recorded in `audit_logs`.
