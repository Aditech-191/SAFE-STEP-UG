# TECHNICAL_DEBT.md

Last updated: 2026-12-29

## Resolved Debt

- Split pure safety/integrity logic into `safety-engine.js` shared between browser and Node tests.
- Removed duplicate alert-card and telemetry DOM builders (consolidated into `createAlertCard` and `renderTelemetry`).
- Removed dead inline `<script>` no-op (`document.querySelector('[id="btn-open-vault"]').click && null`) from `index.html`.
- Removed ~135 lines of unused legacy CSS compatibility rules from `style.css`.
- Fixed class-name drift left behind by commit `f51d3ed` (`.scenario-chip` vs `.x-scenario-tab`, `.tab-btn` vs `.x-inner-tab`, `.toast-notice` vs `.toast-notification`, `.walkthrough-banner.active`, vault and pitch-slide CSS).
- Replaced CMake/CLion `.gitignore` and Linux-only `python3` task in `.vscode/tasks.json`.

## Remaining Debt (Prioritized)

### P2 — Medium
1. **Hardcoded scenario & slide copy inside `safety-engine.js`:** As scenarios/languages grow, split `SCENARIOS`, `DIALECT_SAMPLES`, and `PITCH_SLIDES` into separate JSON/data modules (or build-step bundles while preserving CSP).
2. **Real child-data protection & backend:** Currently zero backend, database, auth, or audit logging exist. Do not attempt to retrofit real child reporting onto client-only storage.
3. **Browser E2E tests:** Add Playwright (or similar) tests in CI to cover tab switching, scenario selection, custom chat, slider threshold updates, vault save/verify/delete/export, modal focus trapping, and mobile layout at 375px/768px/1280px.

### P3 — Low
4. **`bear_mascot.jpg` file size (622 KB):** Oversized for low-bandwidth Uganda Android connections. Resize and re-encode to ~40–80 KB WebP/JPEG (with fallback) when image optimization tooling is available.
5. **`.vscode/launch.json` Linux snap entry:** Contains `/snap/bin/chromium` entry and legacy Chrome launch presets; harmless if unused, can be trimmed if team standardizes on Windows/macOS.
6. **`style.css` minor duplicate selector & unused CSS variables:** Legacy alias custom properties (`--bg-primary`, `--accent-cyan`, etc.) remain in `:root` for backward compatibility and can be pruned once verified unused. Also `.arch-callout` defines `margin-top: 14px` in a second block.
7. **System font polish:** Removing Google Fonts improved privacy and offline readiness; visually verify typography rendering on Android Chrome, Windows Edge/Chrome, and macOS Safari.

### P4 — Documentation / Process
8. **UNSLOP tool unavailable:** UNSLOP repository/skill was not installed locally. Install it if automated documentation-quality checks are desired; existing docs were edited concisely by hand while preserving legal and technical terminology.
9. **Local security scanners:** Add `gitleaks` and `semgrep` jobs to `.github/workflows/ci.yml` once repo permissions/runners allow.
