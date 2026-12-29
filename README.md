# SAFE-STEP-UG

A client-side digital safety companion prototype for children in Uganda, created for the **UCC Testbed Hackathon 2026** (UICT Nakawa).

It demonstrates calm, non-shaming responses to cyberbullying, financial extortion, sexual solicitation, and suspicious media using synthetic fictional scenarios—without turning the child's device into a surveillance tool.

> **Prototype status:** This repository is a static frontend demonstration, not a production safeguarding service. Detection uses deterministic client-side rules rather than a trained ML model, no messages leave the browser, and no real escalation calls or notifications are sent. In Uganda, anyone who needs real help can dial toll-free **Sauti 116**.

## What Is Implemented

- **5 Fictional Safety Scenarios:** Normal Debate, Cyberbullying, Coercion/Extortion, Sexualized Solicitation, and a non-graphic Image Shield placeholder.
- **Local Heuristic Classifier (`safety-engine.js`):** Deterministic weighted keyword/pattern engine running entirely in the browser with explicit uncertainty notes and an adjustable advisory sensitivity threshold. Severe risk markers (sexual solicitation, extortion, self-harm harassment) are never suppressed by the conservative slider setting.
- **Luganda Benchmark Lab:** Three synthetic Luganda test phrases clearly flagged as evaluation benchmarks requiring native-speaker safeguarding review before real-world use.
- **Child-Centred Actions:** Guided breathing pause, simulated contact muting (persisted for the current browser session), one-tap alert dismissal, and a transparent Trusted Adult preview flow with an editable child note.
- **Local Evidence Vault (Demo):** Saves synthetic incident snippets in `sessionStorage` (auto-clears when the tab closes) with genuine Web Crypto `SHA-256` digests, an in-UI **Verify Seal** integrity check, delete/clear controls, and plaintext JSON export.
- **Privacy & Security Controls:** Zero external fonts, scripts, or analytics; strict Content-Security-Policy (`connect-src 'none'`, `script-src 'self'`, `style-src 'self'`) configured in both `vercel.json` and `index.html`.
- **90-Second Demo Tour & 6-Slide Pitch Deck:** Interactive judge walkthrough and keyboard-accessible slide viewer (`ArrowLeft`, `ArrowRight`, `Escape`).

## What Is Not Yet Implemented (Required Before Production)

- Trained and evaluated multilingual ML models (including native-speaker Luganda and youth-slang validation).
- Real image classification or scanning (the Image Shield is a static mock).
- Encrypted-at-rest local storage with user-controlled key management (`sessionStorage` and exported JSON are plaintext).
- Backend API, database, user authentication, authorization, and audited escalation delivery to guardians, counselors, or Sauti 116.
- Institutional ethics approval, legal review, guardian consent, and child assent workflows.

## Project Structure

- `index.html` — Static semantic HTML layout and modal markup (zero inline scripts or inline styles).
- `style.css` — Dark-first responsive CSS with WCAG AA contrast tokens and reduced-motion support.
- `safety-engine.js` — Pure, dependency-free heuristic classifier, scenario data, HTML escaper, and Web Crypto SHA-256 helpers (shared by browser and Node tests).
- `app.js` — DOM controller, event delegation, modal focus management, tour, search, and session vault UI.
- `bear_mascot.jpg` — Companion mascot image.
- `vercel.json` — Deployment config with HTTP security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP/CORP).
- `scripts/verify.js` — Static syntax, CSP, DOM-ID, CSS contract, secret-pattern, and header checks.
- `scripts/dev-server.js` — Zero-dependency local HTTP server with security headers for development.
- `tests/safety-engine.test.js` — Node.js unit test suite (`node --test`).
- `.github/workflows/ci.yml` — Automated CI running `npm run check` and `npm test`.
- `SAFEGUARDING_FRAMEWORK.md` — Safeguarding principles and Uganda legal alignment.
- `UCC_APPLICATION_SUBMISSION.md` — Original UCC hackathon submission draft.

## Local Development & Verification

Requires **Node.js 20+** (no `npm install` needed; there are zero runtime or dev dependencies).

```bash
npm run check   # Static syntax, CSP, DOM/CSS contract, header, and secret checks
npm test        # Unit tests for safety-engine.js
npm run verify  # Runs both check and test
npm run serve   # Starts local server at http://127.0.0.1:8080
```

You can also open `index.html` directly in a browser, though some browsers restrict Web Crypto (`crypto.subtle`) on `file://` origins; use `npm run serve` (`http://127.0.0.1`) for full SHA-256 seal verification.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
