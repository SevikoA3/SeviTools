# SeviTools agent guide

## Product boundaries

- This is a static, browser-only media PWA. Keep media processing and inference local. Do not add uploads, a backend, telemetry, cloud inference, or public deployment.
- Read `DESIGN.md`, `docs/EDITOR_MAGNET.md`, `docs/VISUAL_QA.md`, and `docs/FEATURE_MATRIX.md` for the relevant product requirements. Keep unverified AI paths marked as blockers, not working features.

## UI/UX work and QA

- Load and follow `evidence-based-ui-ux` before interface changes, QA, or visual/accessibility audits. The personal installation is `~/.agents/skills/evidence-based-ui-ux/SKILL.md`. If unavailable, report that and use the project QA documents without claiming the skill was loaded.
- Preserve the existing Argent Machined design tokens and local fonts. Test real editor states, keyboard operation, touch-sized hitboxes, responsive layouts, themes, and reduced motion. Automated tests alone are not a full UI/UX audit.
- Report observed BLOCKER / MAJOR / MINOR findings and distinguish them from untested risks. Never claim screen-reader, physical-phone, usability, codec, model, or performance validation that did not happen.

## Verification

- Map changed files and behavior to existing tests. Start with tests for the changed behavior and directly affected callers. Add integration or browser coverage when shared contracts, worker lifecycle, persistence, or export behavior is affected.
- For localized changes, run only the relevant test files. Use `npm test -- <affected-test-files>` for unit tests and `npm run test:browser -- <affected-spec-files>` for browser tests. Run the full suite for cross-cutting changes, broad refactors, shared test or build infrastructure, release checks, or when focused tests reveal broader risk.
- Run independent checks concurrently when they do not share build outputs, fixtures, ports, browser state, or other mutable resources. Vitest runs selected test files in parallel by default. For several independent browser specs, use one invocation with a bounded worker count, for example `npm run test:browser -- --workers=2 tests/browser/<spec>.spec.ts ...`. The browser test script prepares shared fixtures and uses preview port 4174, so do not start multiple browser test script processes concurrently. Keep model- or media-intensive specs at one worker or a low worker count when resource pressure could affect stability.
- Run `npm run typecheck` for TypeScript contract changes and `npm run build` for bundling, service-worker, or dependency changes. Browser tests use the production build, so build before running them and do not build concurrently with browser tests.
- Add regression coverage for changed behavior. Preserve screenshots and independent output checks in `validation/`; do not treat missing coverage as a pass.
