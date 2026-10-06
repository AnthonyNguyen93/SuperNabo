# Dependency security update — 2026-10-07

## Scope and compatibility
- Next.js 14.2.35 -> pinned 15.5.27; official release: https://github.com/vercel/next.js/releases/tag/v15.5.27
- Read the v15 migration guide: https://nextjs.org/docs/app/guides/upgrading/version-15 . This app does not use synchronous next/headers request APIs or dynamic route params, so no financial-path rewrite is needed.
- Retain React/ReactDOM 18.3.1, supported by the selected package's peer dependency range. No forced peer installation.
- Remove the obsolete swcMinify configuration; Next.js minification remains default.
- Override Next's old pinned PostCSS 8.4.31 with PostCSS 8.5.29 (same major); resolved source-map-js 1.2.2. Regenerated lockfile using npm; no manual lockfile edits.
- Next requires the newer Sharp range, resolving 0.35.5. Installation scripts disabled; frozen npm ci --ignore-scripts used. Native compiler/Sharp verified by the app build rather than running arbitrary postinstall scripts.
- No storage keys, finance calculations, server merge functions, real records, or notification credentials changed.

## Audit results and limitations
- npm audit --omit=dev reports zero known vulnerabilities for this candidate.
- Full npm audit still reports 5 high / 2 moderate entries in the Tailwind 3 toolchain. These are NOT erased or hidden.
- High entries trace to braces <=3.0.3 recursion on attacker-controlled deeply nested glob patterns: https://github.com/advisories/GHSA-vfj7-8cjw-p6xm . No patched braces version is published as of this review.
- Here the build reads the three fixed shallow content globs in tailwind.config.js and repository-owned CSS. No API accepts build glob patterns, uploads arbitrary CSS, or invokes Tailwind on financial records. The affected pattern input is not exposed to app users. Do not build unreviewed source/config or introduce user-supplied glob/CSS processing.
- Moderate selector-parser complexity finding is likewise build-only, parsing reviewed application CSS, not live finance data.
- Defer Tailwind 4 migration (would broadly change CSS/UI). Owner: project maintainer; review by 2026-10-21 or earlier if upstream patches appear or untrusted build-input paths are introduced. Do not describe this as a clean full audit.
- Existing lint setup still skips lint during Next build. Type checks and targeted tests are separate evidence, not a substitute claim that lint ran.

## Verification and release gate
- Frozen install, statement/preview tests, legacy spend/payment/edit/delete/merge tests, reminder authorization/date/delivery tests and optimized build.
- Runtime check must remain in isolated sandbox; API routes must remain 403 there.
- Reminder server environment configuration, staging delivery receipts and actual iPhone receipt are separate outstanding gates. Do not merge solely because the framework build succeeds.
- Rollback: revert this dependency commit and rebuild with the preceding lockfile. Never reset application data. This restores the old dependency risk, so keep reminders disabled while resolving a regression.
