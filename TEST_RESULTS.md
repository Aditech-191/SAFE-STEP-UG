# TEST_RESULTS.md

Last updated: 2026-12-29

All results below are from actual commands executed in this workspace. No checks were fabricated or skipped silently.

## Automated Checks Executed

### 1. `npm run verify` (`node scripts/verify.js && node --test tests/safety-engine.test.js`)
- **Result:** PASS (exit code 0)
- **Static checks (`scripts/verify.js`):**
  - `node --check` passed on `safety-engine.js`, `app.js`, `scripts/verify.js`, `scripts/dev-server.js`, `tests/safety-engine.test.js`.
  - Confirmed zero inline `<script>` blocks, zero inline `on*=` event handlers, zero inline `style=""` attributes, zero non-empty `innerHTML` assignments in `app.js`, and zero `eval`/`new Function`/`document.write`.
  - Confirmed zero external `http://` or `https://` runtime asset links in `index.html`.
  - Confirmed all referenced local assets exist (`style.css`, `safety-engine.js`, `app.js`, `bear_mascot.jpg`).
  - Confirmed every static `document.getElementById(...)` in `app.js` matches an ID in `index.html`.
  - Confirmed critical CSS selectors and `.image-shield-card { position: relative }`.
  - Confirmed `vercel.json` JSON validity and required security headers (`CSP` with `connect-src 'none'` and `script-src 'self'`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
  - Confirmed zero matches for basic hardcoded secret patterns and zero `Math.random()` usage in app/engine code.
- **Unit tests (`node --test tests/safety-engine.test.js`):**
  - Total: **10** | Passed: **10** | Failed: **0** | Duration: **730.97 ms**
  - Tests passed:
    1. All 5 scenarios have valid required schema fields.
    2. `escapeHtml` neutralizes HTML and quote injection vectors.
    3. `classifyText` handles empty, overly long, and benign messages safely.
    4. `classifyText` detects bullying, extortion, and sexual solicitation.
    5. Sensitivity threshold suppresses mild single insult but NEVER suppresses severe risks.
    6. Luganda dialect benchmarks include explicit evaluation disclaimer.
    7. Web Crypto SHA-256 hashing is deterministic and detects tampering.
    8. `validateEvidenceRecord` rejects malformed or tampered storage records.
    9. `generateIncidentId` produces valid `INC-XXXXXX` identifiers.
    10. `sanitizeThreshold` clamps out-of-range and non-numeric inputs.

### 2. Local Dev Server Route & Header Probe (`scripts/dev-server.js` on `127.0.0.1:8188`)
- **Result:** PASS (exit code 0)
- Verified responses:
  - `/` → `200 text/html; charset=utf-8` (`CSP` present, `X-Content-Type-Options: nosniff`)
  - `/style.css` → `200 text/css; charset=utf-8` (`CSP` present, `nosniff`)
  - `/safety-engine.js` → `200 text/javascript; charset=utf-8` (`CSP` present, `nosniff`)
  - `/app.js` → `200 text/javascript; charset=utf-8` (`CSP` present, `nosniff`)
  - `/bear_mascot.jpg` → `200 image/jpeg` (`CSP` present, `nosniff`)
  - `/package.json` → `404 text/plain; charset=utf-8` (non-allowlisted file blocked)
  - `/../secret` → `404 text/plain; charset=utf-8` (path traversal blocked)

## Not Executed / Unverified

- **Real browser visual, console, responsive, and interactive E2E testing:** Not executed (no Playwright/headless browser verification ran in this sandbox). Open `http://127.0.0.1:8080` via `npm run serve` to verify manually across desktop and mobile viewports, including checking browser DevTools console for zero CSP violations.
- **Live Vercel deployment verification:** Not executed (no deployment performed; requires approval and live URL check via `curl -I`).
- **External security CLIs (`semgrep`, `gitleaks`, `osv-scanner`, OWASP ZAP):** Not installed locally, so not run.
- **Dependency audit (`npm audit`):** Not applicable currently because `package.json` has zero dependencies and no lockfile.
- **UNSLOP automated scan:** Not installed locally, so not run.
