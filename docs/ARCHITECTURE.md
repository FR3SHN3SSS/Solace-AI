# Architecture — Current State and Target

Update this file whenever a subsystem's shape changes. If this file and the code disagree, the code wins and the disagreement gets fixed in the same task.

## Stack

- TanStack Start + React 19 + Vite + TypeScript
- Supabase: Postgres, Auth (email/password + Google OAuth), pgvector
- Google Gemini called directly (shared gateway)
- Package manager: npm (`package-lock.json` is the only lockfile). Scripts: `npm run dev` (port 8080), `build`, `lint`
- Error reporting: console only (`console.error` in the root error boundary); no Sentry yet

## Current shape (verified 2026-11-30)

Routes (`src/routes/`): landing (`index.tsx`), `auth.tsx`, `onboarding.tsx`, `reset-password.tsx`, and authenticated routes under `_authenticated/` (dashboard, coach list/detail, mood, journal, habits, exercises, thought-records, insights, settings).

Services (`src/services/`): coach, memory, graph, profile, prediction, interventions.

Memory engine (`src/memory/`): `extractor.ts` (fact extraction), `embeddings.ts` (Gemini embeddings), `repository.ts`, `retrieval.ts` (pgvector `match_memories` RPC, dedup by similarity, importance-weighted reranking), `service.ts`, `types.ts`. Wired into the coach flow via `src/features/coach/functions.ts`.

Database: 7 migrations (July 2026). Embeddings live in a `vector(3072)` column on `memories`. Live project ref: `tplejimvmqwiotvdvzvj` (per config.toml; some docs still cite the old ref — fix them).

## Known gaps (do not rediscover these; fix them per the plan)

- Prediction → intervention loop exists as services but is **not in the coach path**. No route calls prediction, graph, or interventions backends.
- Memory: no pruning/decay, no true duplicate merging, no contradiction handling.
- Coach history bug: ascending order + `.limit(40)` loads the oldest messages.
- Delete-my-data skips memories, eg_nodes, eg_edges, user_profile_insights, intervention_logs, prediction_snapshots, profiles, and the auth user; ignores errors.
- No rate limiting; extraction failures are silent; each coach message can trigger up to 4 Gemini calls plus embeddings.
- Stale generated Supabase types (46 `as never` casts). 27 direct `supabase.from()` calls across 10 routes bypass the services layer.
- No tests, no CI, no deployment. Live path never tested with real keys.
- Lovable code and dependencies are removed from `src/`, `package.json`, the lockfile, and config (2026-12-03). Remaining mentions are only in historical docs (`docs/archive/REPOSITORY_AUDIT.md`, the reference snapshots, `docs/archive/`).
- Dependency vulnerabilities: `npm audit` shows 22 (7 critical, 6 high) as of 2026-12-03, down from 34. Runtime-relevant ones are in `@tanstack/react-start` and `zod`; see DEVELOPMENT_PLAN Phase 0.
- `supabaseAdmin` (service-role client, `src/integrations/supabase/client.server.ts`) exists but nothing uses it yet; `SUPABASE_SERVICE_ROLE_KEY` is not in `.env`. Needed for deleting the auth user.
- Reference snapshots in `docs/` (`AI_FLOW`, `DATA_FLOW`, `DATABASE_DOCUMENTATION`, `DEPENDENCY_GRAPH`, `PROJECT_STRUCTURE`) predate the Lovable removal; code wins on any disagreement.

## Target shape (job-search pivot)

The stack and memory engine stay. What changes:

- **Onboarding** captures search stage, months searching, optional visa deadline, top triggers, weekly application target.
- **Pipeline state** becomes first-class context for the coach: recent rejections, upcoming interviews, application counts.
- **Extractor v2** tags job-search triggers and coping outcomes in addition to facts.
- **Interventions move into the coach path:** trigger detected (memory + recent mood + pipeline events) → one matched intervention → mood re-rating + next action → outcome logged to `intervention_logs` and fed back into intervention choice.
- **Coach modes:** Rejection Debrief, Interview Eve, Ghosting Spiral, Motivation Reset.
- **Hidden for beta:** journal, habits, exercises library, graph UI (code kept, navigation removed).
- **Instrumentation:** activation, intervention completion, mood delta, applications sustained — logged from day one of the beta.

## Data safety rules

- Every table storing user data must be covered by delete-my-data, including the auth user. Deletion errors surface; no success toast on partial failure.
- RLS on every user-data table; verify with a second test account.
- Partner reporting (future B2B) is aggregate and anonymized only. Private chat content is never shared.
- `.env` is gitignored and was never committed; keep it that way. Secrets never enter the repo or docs.
