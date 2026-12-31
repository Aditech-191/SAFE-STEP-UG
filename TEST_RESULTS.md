# TEST_RESULTS.md

Last updated: 2026-12-31

All results below are from actual commands executed in this workspace. No checks were fabricated or skipped silently.

## Automated Checks Executed

### 1. `npm run verify` (`node scripts/verify.js && node --test tests/safety-engine.test.js tests/server-api.test.js`)
- **Result:** PASS (exit code 0)
- **Static checks (`scripts/verify.js`):**
  - `node --check` passed on `safety-engine.js`, `app.js`, `src/*.js`, `server/*.js`, `scripts/*.js`, `tests/*.js`.
  - Confirmed zero inline `<script>` blocks, zero inline `on*=` event handlers, zero inline `style=""` attributes, zero non-empty `innerHTML` assignments in `app.js`, and zero `eval`/`new Function`/`document.write`.
  - Confirmed zero external `http://` or `https://` runtime asset links in `index.html`.
  - Confirmed all referenced local assets exist (`style.css`, `safety-engine.js`, `src/api-client.js`, `src/shared-nav.js`, `src/auth-modal.js`, `app.js`, `bear_mascot.jpg`).
  - Confirmed every static `document.getElementById(...)` in `app.js` matches an ID in `index.html`.
  - Confirmed critical CSS selectors and `.image-shield-card { position: relative }`.
  - Confirmed `vercel.json` JSON validity and required security headers.
  - Confirmed zero matches for basic hardcoded secret patterns and zero `Math.random()` usage in app/engine code.
- **Unit & API Security Tests (`node --test tests/safety-engine.test.js tests/server-api.test.js`):**
  - Total: **14** | Passed: **14** | Failed: **0** | Duration: **949.56 ms**
  - Covers: 5 scenario schemas, HTML escaping, classification & severe-risk invariants, Luganda benchmark disclaimers, Web Crypto SHA-256 verification, malformed record rejection, `INC-XXXXXX` ID generation, threshold clamping, `SESSION_SECRET` production guard, `/api/health` + security headers + static allowlist, auth registration + privilege-escalation guard (`role: 'admin'` -> `'child'`), login, CSRF rejection (`403`), IDOR isolation (`404`/empty), trusted contacts + `pending_review` escalation queue, audit logs, and `/api/classify`.

### 2. Production Server Route & Header Probe (`server/app.js` in-memory SQLite)
- **Result:** PASS (exit code 0)
- Verified `/`, `/style.css`, `/safety-engine.js`, `/src/api-client.js`, `/src/shared-nav.js`, `/src/auth-modal.js`, `/app.js`, `/bear_mascot.jpg`, and `/api/health` return `200`, while `/server/db.js` returns `404`.

## Not Executed / Unverified

- **Real browser visual, console, responsive, and interactive E2E testing:** Not executed (no Playwright/headless browser verification ran in this sandbox). Open `http://127.0.0.1:8080` via `npm run serve` to verify manually across desktop and mobile viewports, including checking browser DevTools console for zero CSP violations.
- **Live Vercel deployment verification:** Not executed (no deployment performed; requires approval and live URL check via `curl -I`).
- **External security CLIs (`semgrep`, `gitleaks`, `osv-scanner`, OWASP ZAP):** Not installed locally, so not run.
- **Dependency audit (`npm audit`):** Not applicable currently because `package.json` has zero dependencies and no lockfile.
- **UNSLOP automated scan:** Not installed locally, so not run.
