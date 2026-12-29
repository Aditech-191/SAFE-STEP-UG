# SECURITY_FINDINGS.md

Last updated: 2026-12-29

Scope: Static client-side codebase (`index.html`, `style.css`, `safety-engine.js`, `app.js`, `vercel.json`, `scripts/`, `tests/`). No backend, database, auth service, or third-party npm runtime dependencies exist.

## Resolved Findings

| ID | Severity | Finding | Evidence (Before) | Remediation |
|---|---|---|---|---|
| SEC-01 | High | Missing HTTP security headers and Content-Security-Policy for Vercel deployment | No `vercel.json` existed; inline `<script>` in `index.html` and inline `onclick` in `app.js` blocked strict CSP. | Added `vercel.json` with CSP (`default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; frame-ancestors 'none'`), HSTS, `nosniff`, `DENY`, `no-referrer`, `Permissions-Policy`, COOP/CORP, plus `<meta>` CSP fallback. Removed all inline scripts, handlers, and styles. |
| SEC-02 | High | Misleading "SHA-256 tamper-evident" integrity hash using `Math.random()` and fake hardcoded seed hash | `app.js` built `SHA256:` from 32 random hex chars via `Math.random()` without hashing content; seed used hardcoded hex string. | Implemented real Web Crypto `SHA-256` over canonical JSON (`safety-engine.js`), `crypto.getRandomValues` for IDs, and **Verify Seal** UI check. Returns explicit `UNAVAILABLE:webcrypto-disabled` when Web Crypto is absent. |
| SEC-03 | High | False reassurance on child crisis flows (demo claimed real escalation / live Sauti 116 connection) | `confirmAdultEscalation()` toasted "Trusted Adult request sent!"; Sauti 116 modal stated "Connected to Sauti 116". | Explicitly labeled confirmation and Sauti modal as **Demo / Simulator**, added direct `tel:116` links, and updated Privacy copy. |
| SEC-04 | Medium | Third-party Google Fonts CDN leaked visitor metadata and broke offline/zero-tracker claim | `index.html` loaded `fonts.googleapis.com` and `fonts.gstatic.com`. | Removed external font requests; `scripts/verify.js` enforces zero external `http(s)` asset references. |
| SEC-05 | Medium | Fragile `innerHTML` interpolation and inline `onclick="shredVaultRecord('${item.incidentId}')"` | `app.js` built alert cards, vault items, and pitch slides with `innerHTML` and inline JS strings. | Replaced all non-empty `innerHTML` rendering with `createElement` + `textContent` and event delegation. `scripts/verify.js` enforces this. |
| SEC-06 | Medium | Misleading "Encrypted Local Evidence Vault" claim without encryption or key management | UI claimed vault storage was encrypted; data was actually plaintext JS array lost on reload. | Switched to `sessionStorage` (auto-clears on tab close) with strict schema validation (`validateEvidenceRecord`) and clearly disclosed records and JSON exports are **not encrypted at rest**. |
| SEC-07 | Medium | Conservative slider could confuse users about suppressing critical threats | Slider previously didn't affect classification at all. | Wired slider into `classifyText` with a hard safety invariant: severe sexual solicitation, coercion/extortion, and self-harm harassment are never suppressed. |
| SEC-08 | Low | Non-runtime repo files could be served publicly on Vercel static deploy | No `.vercelignore` existed. | Added `.vercelignore` excluding `scripts/`, `tests/`, `.github/`, `.vscode/`, `package.json`, and internal markdown docs. |
| SEC-09 | Low | No automated secret, CSP, or contract verification; wrong `.gitignore` | `.gitignore` was CMake/CLion (missing `.env`, `.vercel`). | Updated `.gitignore`; added `scripts/verify.js` (syntax, CSP, DOM/CSS contracts, `Math.random`, secret patterns) and GitHub Actions CI. |

## Open / Accepted Risks & Production Blockers

| ID | Severity | Risk | Status / Mitigation Needed |
|---|---|---|---|
| RISK-01 | High (if deployed as real product) | No encrypted-at-rest storage on shared devices | Acceptable **only** for synthetic hackathon demo with `sessionStorage`. Production requires OS-level keystore / authenticated backend storage. |
| RISK-02 | High (if deployed as real product) | No authentication, authorization, server-side RBAC, or real escalation backend | Out of scope for static MVP; required before handling any real child report. |
| RISK-03 | Medium | Deterministic regex/keyword rules have high false-negative/false-positive risk vs real abuse phrasing and Ugandan languages | Explicitly disclosed in UI/docs as advisory prototype rules. Formal evaluation required before real use. |
| RISK-04 | Low | Automated SAST/SCA CLIs (`semgrep`, `gitleaks`, `osv-scanner`, OWASP ZAP) not installed in this environment | Not run. Note zero npm dependencies exist, so `npm audit` has no dependency tree to scan. Recommend enabling Semgrep/Gitleaks in GitHub Actions as the repo grows. |
| RISK-05 | Low | Live `vercel.json` HTTP headers not verified against deployed Vercel URL | Headers verified via `scripts/verify.js` and local `scripts/dev-server.js`; verify deployed headers with browser DevTools / `curl -I` after authorized Vercel deploy. |
