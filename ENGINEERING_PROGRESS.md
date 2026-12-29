# ENGINEERING_PROGRESS.md

Last updated: 2026-12-29

## Baseline Summary

- **Repository:** `h:\SAFE-STEP-UG` (branch `main`, clean working tree at HEAD `f51d3ed`, "UI/UX update 2").
- **Architecture:** Pure static client-side HTML/CSS/JS prototype (no backend, no database, no authentication, no build step, no `package.json`, no tests, no CI, no `vercel.json`).
- **Skills / Tooling Check:**
  - Antigravity global/repo skill directories checked: no skills installed; **UNSLOP is not installed** globally or inside the repository.
  - Available tools: `node` v26.14.0, `npm` 11.21.3, `npx`, `git`.
  - Unavailable tools: `pnpm`, `semgrep`, `gitleaks`, `osv-scanner`, `vercel`, `unslop`, working `python` (Windows Store stub blocked).

## Completed Work

### P0 — Security, Privacy & Child-Safety Honesty
- Removed external Google Fonts CDN links from `index.html` to eliminate third-party network/IP leakage and align with zero-tracker claims.
- Eliminated all inline `<script>` blocks, inline `on*=` event handlers, and inline `style=""` attributes across `index.html`, `safety-engine.js`, and `app.js`.
- Added strict Content-Security-Policy (`connect-src 'none'`, `script-src 'self'`, `style-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`) in `vercel.json` (plus `<meta>` fallback in `index.html`) and HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP, and CORP headers.
- Replaced unsafe/untrusted DOM rendering (`innerHTML` template strings with inline `onclick`) with `textContent` and event delegation.
- Replaced fake `Math.random()` `"SHA256:"` hashes in the Evidence Vault with real Web Crypto `crypto.subtle.digest('SHA-256', ...)` over canonical JSON, `crypto.getRandomValues` for incident IDs, and an in-UI **Verify Seal** check.
- Added strict schema validation (`validateEvidenceRecord`) before reading records from `sessionStorage` (auto-clears on tab close rather than persisting indefinitely in `localStorage`).
- Corrected misleading child-safety labels: Trusted Adult confirmation and Sauti 116 modal clearly indicate **Demo / Simulator**, added direct `tel:116` links, labeled the engine honestly as a deterministic **heuristic rule engine** (not trained ML), and disclosed that `sessionStorage` and exported JSON are plaintext.
- Added `.vercelignore` so non-runtime files (`scripts/`, `tests/`, `.github/`, `.vscode/`, internal markdown reports, `package.json`) are excluded from public Vercel deployments.

### P1 — Broken Core Functionality Fixed (Regressions from `f51d3ed`)
- Extracted `safety-engine.js` (pure shared engine for browser + Node tests) and consolidated duplicated chat alert/telemetry/classification logic.
- Fixed scenario tabs (`.x-scenario-tab` mismatch vs `.scenario-chip`) and synced `aria-selected`, contact avatar/name, muted state, and `#sidebar-current-scenario`.
- Fixed inner Companion Hub tabs (`.x-inner-tab` mismatch vs `.tab-btn`) with unified `switchTab()` syncing sidebar nav, mobile nav, and inner tabs.
- Fixed invisible 90-second walkthrough banner (`.walkthrough-banner.active` toggle instead of `display: flex`).
- Fixed unstyled toast notifications (`.toast-notification` instead of `.toast-notice`).
- Added missing CSS for Vault items (`.vault-item*`, `.btn-verify`, `.btn-shred`, `.vault-seal-status`) and Pitch Deck slides (`.slide-number-badge`, `.slide-heading`, `.slide-bullets`, `.slide-speaker-notes`).
- Fixed `.image-shield-card { position: relative; }` so the overlay stays contained inside the media card.
- Preserved `bear_mascot.jpg` inside `#companion-emoji` using mood ring/dot classes instead of overwriting `textContent`.
- Fixed `dismissAlertCard` to dismiss the clicked alert card (or latest active card) instead of always the first card.
- Wired up sensitivity slider to actively threshold advisory bullying signals while guaranteeing severe threats are never suppressed.
- Added `Incoming` vs `Child` sender toggle (defaulting to `Incoming` for realistic message testing).
- Wired up right-sidebar search input and Hackathon Brief Coverage quick-jump items.
- Switched Vault export from `data:` URI to `Blob` + `URL.createObjectURL` with revocation.
- Updated Trusted Adult preview modal to show the actual latest flagged snippet, sender, timestamp, and editable child note.

### P2 — Accessibility, Hygiene, DevOps & Testing
- Upgraded `--x-text-muted` contrast from `#536471` (~3.3:1) to `#8494a3` for WCAG AA readability and added skip link, `[hidden]` handling, and `@media (prefers-reduced-motion: reduce)`.
- Converted Trusted Adult recipient cards to `<button role="radio">` inside `role="radiogroup"`, added modal backdrop close, `Escape`, `aria-hidden` sync, focus trap, and focus restoration.
- Removed dead inline script no-op in `index.html` and ~135 lines of unused legacy CSS in `style.css`.
- Replaced CMake/CLion `.gitignore` with web/Node/Vercel/OS ignores.
- Updated `.vscode/tasks.json` to use `node scripts/dev-server.js` (Windows/Linux compatible).
- Added zero-dependency `package.json`, `scripts/verify.js`, `scripts/dev-server.js`, `tests/safety-engine.test.js`, and `.github/workflows/ci.yml`.
- Updated `README.md` and `SAFEGUARDING_FRAMEWORK.md`, and added an archival status note to `UCC_APPLICATION_SUBMISSION.md`.

## Remaining Before Production

1. Interactive browser E2E & visual QA (not executed in headless sandbox).
2. Real backend architecture, auth/RBAC, encrypted-at-rest storage, and live escalation integrations (out of scope for static prototype).
3. Formal evaluation of NLP/image models (including native-speaker Luganda dataset review) and image asset compression for `bear_mascot.jpg`.
4. Install/run `semgrep`, `gitleaks`, or external DAST (OWASP ZAP) in CI or staging once a backend is added.
5. Install UNSLOP locally if automated prose checks are required.
