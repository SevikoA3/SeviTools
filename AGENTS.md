# SeviTools agent guide

## Product boundaries

- This is a static, browser-only media PWA. Keep media processing and inference local. Do not add uploads, a backend, telemetry, cloud inference, or public deployment.
- Read `DESIGN.md`, `docs/EDITOR_MAGNET.md`, `docs/VISUAL_QA.md`, and `docs/FEATURE_MATRIX.md` for the relevant product requirements. Keep unverified AI paths marked as blockers, not working features.

## UI/UX work and QA

- Load and follow `evidence-based-ui-ux` before interface changes, QA, or visual/accessibility audits. The personal installation is `~/.agents/skills/evidence-based-ui-ux/SKILL.md`. If unavailable, report that and use the project QA documents without claiming the skill was loaded.
- Preserve the existing Argent Machined design tokens and local fonts. Test real editor states, keyboard operation, touch-sized hitboxes, responsive layouts, themes, and reduced motion. Automated tests alone are not a full UI/UX audit.
- Report observed BLOCKER / MAJOR / MINOR findings and distinguish them from untested risks. Never claim screen-reader, physical-phone, usability, codec, model, or performance validation that did not happen.

## Verification

- Unit tests: `npm test`
- Type check: `npm run typecheck`
- Production build: `npm run build`
- Browser tests against the production preview: `npm run test:browser`
- Add regression coverage for changed behavior. Preserve screenshots and independent output checks in `validation/`; do not treat missing coverage as a pass.
