# Development Plan — Job-Search Resilience Pivot

Goal: an invite-only beta used by ~30 beachhead users (international graduates on an OPT clock + laid-off tech workers, 1–6 months into an active search) where one loop works end to end — trigger detected → intervention offered → outcome logged — with retention and mood-recovery numbers to show.

Rules: one task per session, one commit per task. Update this file in the same task. Check a box only after Praktan has reviewed the diff, run the app, and committed.

## Phase 0 — Repo hygiene (Week 1)

- [x] Commit the 2026-12-01 docs triage and workflow change (`CLAUDE.md`, `docs/`, `.gitignore`). Suggested: `docs: adopt v2 workflow and triage legacy docs`
- [x] Review and commit the uncommitted Mac work (plain `vite.config.ts` from Sep 2026, October build work). Suggested commit: `fix(vite): remove orphaned Lovable mcpPlugin from vite.config.ts`
- [x] Remove remaining Lovable remnants (audit 2026-12-01): `@lovable.dev/cloud-auth-js`, `mcp-js`, `vite-tanstack-config` in package.json; unused `ai`, `@ai-sdk/react`, `@ai-sdk/openai-compatible` (confirm no imports first); `src/lib/lovable-error-reporting.ts` and its call in `src/routes/__root.tsx`; "Connect Supabase in Lovable Cloud" strings in `client.ts`, `client.server.ts`, `auth-middleware.ts`; Lovable entries in `bunfig.toml`; `.lovable/` line in `.gitignore`; stale lockfile entries. `AGENTS.md` is gitignored and untracked, so edit it locally (no commit effect). Committed as `fff2ae2` (2026-12-03).
- [x] **Decided 2026-12-03: npm.** `bun.lock` and `bunfig.toml` deleted in `fff2ae2`; `package-lock.json` is the only lockfile.
- [x] After Phase 0 merges, move `docs/REPOSITORY_AUDIT.md` to `docs/archive/`. Done 2026-12-04.
- [x] Merge `refactor/remove-lovable` into `main`. Fast-forwarded and pushed 2026-12-04; `main`, `origin/main` and the branch all at `4716195`.
- [ ] Confirm the Supabase project ref in `supabase/config.toml` (`tplejimvmqwiotvdvzvj`) is the live project and that all 7 migrations are applied to it. Fix stale docs that cite the old ref.
- [ ] Regenerate Supabase types with the CLI; remove the 46 `as never` casts that stale types caused.
- [ ] Dependency security update (separate task, design first). `npm audit` reports 22 vulnerabilities (7 critical, 6 high); it was 34 (9 critical) before the Lovable removal. Runtime-relevant: the `@tanstack/react-start` chain (reflected XSS in server-function responses, `seroval` memory-exhaustion DoS) and `zod` (high; the fix is a major bump). The rest is dev tooling or Windows-specific (vite dev server, eslint plugins, browserslist, esbuild, cross-spawn). Try plain `npm audit fix` first and review the diff; never `--force`. Re-run build and a click-through after.
- [ ] Build cleanup (low priority, separate small tasks). Found in the 2026-12-03 `npm run build`: replace the `vite-tsconfig-paths` plugin with `resolve.tsconfigPaths: true` in `vite.config.ts` (Vite 8 supports it natively; the plugin was ~45% of client build time); change the 5 `createServerFn().inputValidator()` calls in `src/features/coach/functions.ts` to `.validator()` as the TanStack warning asks; re-time the client build (6m29s on the first build after reinstall) and look at the 609 kB main chunk.

## Phase 1 — Fix the three blockers (Week 1)

- [ ] Coach history bug: `sendCoachMessage` orders ascending with `.limit(40)`, so after 40 messages the model sees the oldest turns. Load the latest 40 in chronological order. Add a regression check.
- [ ] Delete-my-data completeness: deletion must cover memories, eg_nodes, eg_edges, user_profile_insights, intervention_logs, prediction_snapshots, profiles, and the auth user. Surface errors; never show a success toast on partial failure.
- [ ] Rate limiting + visible failures: add rate limits on coach/AI endpoints; make extraction failures visible in logs/UI instead of silent; stop coach replies waiting on non-essential AI calls (move extraction after the reply where possible).

## Phase 2 — Live proof (end of Week 1)

- [ ] Run the app against real Supabase + Gemini keys (no dummy env values).
- [ ] Manual test script, all passing: sign up (email + Google), onboarding, coach reply, cross-session memory recall (state a trigger in session 1, verify recall in a later session), mood check-in, delete-my-data removes everything.
- [ ] Record results in SESSION_LOG.md. Fix anything that fails before Phase 3.

## Phase 3 — Narrow to the job-search loop (Weeks 2–3)

- [ ] Onboarding v2: search stage, months searching, visa deadline (optional, no visa advice), top triggers, weekly application target.
- [ ] Home screen v2: today's search state — quick check-in, upcoming interview, recent trigger pattern, one next action. Replace greeting + mood trend.
- [ ] Hide journal, habits, exercises library, and graph UI from navigation (keep code; do not delete yet).
- [ ] Coach modes: Rejection Debrief, Interview Eve, Ghosting Spiral, Motivation Reset. Coach context includes pipeline state (recent rejections, upcoming interviews, what helped before).
- [ ] Memory extractor v2: tag job-search triggers and coping outcomes (what hit hardest, what helped).
- [ ] Wire the loop: trigger detected (memory + recent mood + pipeline events) → one matched intervention → mood re-rating + one next action → outcome written to intervention_logs and used to choose the next intervention.
- [ ] Thought records become rejection debriefs. Weekly insights become the resilience report (triggers faced, recovery time, applications sustained, what helped).
- [ ] Instrumentation: log activation, intervention completion, mood delta per intervention, weekly applications sustained. No analytics = no beta.

## Phase 4 — Concierge beta (Weeks 4–6)

- [ ] Recruit 30 beachhead users (OPT communities, layoff communities, LinkedIn). Invite-only.
- [ ] Weekly user conversations (5/week minimum). Log findings in SESSION_LOG.md.
- [ ] Track: week-4 retention while still searching, intervention completion rate, mood change after debriefs, applications sustained per week. Report graduation churn (got a job) separately from give-up churn.
- [ ] Fix only what blocks the loop. No new features during beta.

## Phase 5 — Payer pilot (Weeks 7–12)

- [ ] 20 partner conversations: staffing firms, outplacement providers, bootcamps, university career centers. Dexperts Inc is the warmest first call.
- [ ] Goal: one paid pilot or signed LOI. Test pricing hypothesis: ~$25 per candidate per month for staffing/outplacement.
- [ ] Partner reporting (if a pilot lands): aggregate, anonymized persistence metrics only. Never share private chat content.

## Gates and kill criteria

Do not raise funding until: 100 active beta users, a retention curve that flattens, measurable mood recovery after interventions, and one payer pilot.

Kill or pivot if: week-4 retention under 25%, zero payer interest after 20 partner calls, or users only show up in crisis. Pivot option: B2B tool for coaches/therapists (between-session support).

## Naming (parallel, max 2 days)

- [ ] Check trademark, domain, and App Store availability for Sthirta (top pick), Sahaj, Dhiraj. Commit to one name; rename repo/app strings in a single scoped task.
