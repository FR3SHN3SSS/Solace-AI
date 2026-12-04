# Session Log

One dated entry per working session, newest first. Keep entries short: task, outcome, verification, next step. This is the memory Claude sessions don't have.

## 2026-12-04 — Merge to main; archive the Lovable audit

- **Task:** DEVELOPMENT_PLAN Phase 0, merge and doc cleanup.
- **Outcome:** Praktan committed the plan/log docs (`4716195`) and fast-forwarded `main` to the branch, then pushed. `main`, `origin/main`, `origin/HEAD` and `refactor/remove-lovable` are all at `4716195`. Moved `docs/REPOSITORY_AUDIT.md` to `docs/archive/` with an ARCHIVED banner; updated `CLAUDE.md` §9, `ARCHITECTURE.md` path, plan boxes, `DECISIONS.md`.
- **Verification:** Praktan's `git log --oneline -3` and `git status` (up to date with `origin/main`, clean). Docs-only change this session; no code run.
- **Next:** Confirm all 7 migrations on `tplejimvmqwiotvdvzvj` (`npx supabase login`, `npx supabase migration list`), then regenerate types and remove the 46 `as never` casts.

## 2026-12-03 — Remove Lovable code, packages, and config

- **Task:** DEVELOPMENT_PLAN Phase 0, "Remove remaining Lovable remnants" plus the package-manager decision.
- **Outcome:** Deleted `src/lib/lovable-error-reporting.ts`, `bun.lock`, `bunfig.toml`, local `AGENTS.md`. Root error boundary now uses `console.error`. Supabase env errors point to `.env`. Removed 6 unused packages (3 `@lovable.dev/*`, `ai`, `@ai-sdk/react`, `@ai-sdk/openai-compatible`) and regenerated `package-lock.json` (`npm install --package-lock-only`, `node_modules` untouched). Removed `.lovable/` from `.gitignore`. Docs switched from bun to npm.
- **Verification:** `npx tsc --noEmit` clean; `eslint` 0 errors, 6 pre-existing warnings; no `ai`/`@ai-sdk`/`@lovable.dev` imports anywhere in `src/`; no Lovable references outside docs. Praktan ran `npm install` on the Mac: removed 131 packages (matches the lockfile diff). `npm audit` went from 34 to 22 vulnerabilities (critical 9 to 7); the remainder is tracked in DEVELOPMENT_PLAN Phase 0. Praktan's `npm run build` passed (client 6m29s, server 18.9s; warnings only: `vite-tsconfig-paths` deprecation, 5 `inputValidator()` deprecations, one chunk over 500 kB). `npm run dev` not run by Claude (Mac `node_modules`). Committed as `fff2ae2` and pushed to `refactor/remove-lovable`.
- **Next:** Merge `refactor/remove-lovable` into `main` (fast-forward), confirm Supabase migrations are applied, regenerate types.

## 2026-12-01 — Audit, workflow change, and docs triage

- **Task:** Read-only repo audit, then adopt the new workflow (Claude edits; Praktan commits) and triage legacy docs.
- **Outcome:** Audit found `refactor/remove-lovable` 6 commits ahead of `origin/main`, only `vite.config.ts` and `CLAUDE.md` modified plus new docs untracked, Lovable remnants and the coach-history and delete-my-data bugs confirmed in code. Then: updated `CLAUDE.md` (§2-§4, new §9 doc map), promoted `*_NEW` docs to canonical names, added status banners to reference snapshots, fixed the old Supabase ref in `DATABASE_DOCUMENTATION`, archived obsolete docs to `docs/archive/`, gitignored `supabase/.temp/` and `Claude outputs/`.
- **Verification:** `npx tsc --noEmit` clean; `eslint` 0 errors, 6 warnings (pre-existing). Build and dev server not run. No source code changed.
- **Next:** Praktan commits the docs change and `vite.config.ts` (separate commits), then the Lovable-remnants removal task (design first).

## 2026-11-30 — Planning: job-search resilience pivot

- **Task:** Decide positioning and forward plan.
- **Outcome:** Pivot approved by Praktan: job-search resilience coach; beachhead = OPT-clock graduates + laid-off tech workers 1–6 months in; payer = staffing/outplacement first. Rename to a coined desi-rooted name (Sthirta leading). Full plan written (12-page PDF, emailed to Praktan).
- **Verification:** Codebase state verified against GitHub `refactor/remove-lovable` (7 commits, tip 2026-08-11); remote main holds only the initial commit; September/October Mac work still uncommitted.
- **Next:** Phase 0 — commit uncommitted Mac work, finish Lovable removal, merge to main.

## 2026-10-29 — Codebase interview prep (Claude app)

- **Task:** Prepare to explain the codebase.
- **Outcome:** Interview script produced. Known weaknesses named: three extra AI calls per coach reply, delete-my-data gap, keyword-only crisis detection.
- **Verification:** None (no code changed). Live Gemini/Supabase demo path still untested.
- **Next:** (superseded by 2026-11-30 plan)

## 2026-10-11 — Project audit (Claude app)

- **Task:** Read-only audit of project state.
- **Outcome:** Working CBT-style coaching app; TypeScript clean; build passes on a scratch copy with dummy env values. Lovable removal ~70% in the working tree. Bugs found: coach history loads oldest 40; delete-my-data incomplete; slow coach replies with silent extraction failures; no rate limiting; stale Supabase types (46 `as never` casts); 27 direct `supabase.from()` calls bypass services.
- **Verification:** Build on scratch copy only. Dev server, sign-in, coach not live-tested. `.env` confirmed gitignored, never committed. Supabase project ref changed to `tplejimvmqwiotvdvzvj`; migration status on new project unverified.
- **Next:** (superseded by 2026-11-30 plan)

## 2026-09-22 — Project status and next steps (Claude app)

- **Task:** Execute Day 1 of the 25-day plan.
- **Outcome:** `vite.config.ts` rewritten without the Lovable wrapper; validated (build, dev, eslint pass; 6 pre-existing warnings). Suggested commit: `fix(vite): remove orphaned Lovable mcpPlugin from vite.config.ts` — still uncommitted as of 2026-11-30.
- **Verification:** Claude-side checks passed. Manual checks left for Praktan: `bun run dev`/`bun run build` on the Mac, click-through in a real browser, decide on `css.transformer: "lightningcss"`.
- **Next:** Commit this work (Phase 0).
