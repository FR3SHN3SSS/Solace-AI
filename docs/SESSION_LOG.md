# Session Log

One dated entry per working session, newest first. Keep entries short: task, outcome, verification, next step. This is the memory Claude sessions don't have.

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
