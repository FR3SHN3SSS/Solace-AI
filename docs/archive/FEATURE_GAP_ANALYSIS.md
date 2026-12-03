> **ARCHIVED 2026-12-01.** Measured the code against the original broad "Personal Intelligence Platform" spec (PRD, FEATURE_SPECS, etc.), which the 2026-11-30 job-search pivot replaced. Gaps that still matter now live in `docs/ARCHITECTURE.md` (Known gaps) and `docs/DEVELOPMENT_PLAN.md`. History only; do not treat as current.

# Solace — Feature Gap Analysis

Current implementation vs. intended product. No source code, migrations, or configuration were modified to produce this document.

## Sources

**Current implementation** (all verified against the actual repository at `/Users/praktanpulekar/Desktop/Solace Project docs/mindful-companion-main`):

- `docs/PROJECT_STRUCTURE.md`, `docs/DEPENDENCY_GRAPH.md`, `docs/DATA_FLOW.md`, `docs/AI_FLOW.md`, `docs/DATABASE_DOCUMENTATION.md`
- `docs/LOVABLE_MIGRATION_PLAN.md` — used in place of `docs/REPOSITORY_AUDIT.md` per user confirmation that this is the same document (it contains the KEEP/REFACTOR/REMOVE/UNKNOWN audit, updated for the in-progress Lovable-removal effort).
- Direct verification against `src/`, `supabase/migrations/`, and `package.json` where the above docs left something ambiguous (grep checks for realtime, Husky, CI, Vercel config, OpenAI usage, streaming, rate limiting, audit logging, avatar/storage, Apple OAuth, email verification — see inline citations below).

**Intended product** — 20 files supplied from `/Users/praktanpulekar/Desktop/Solace Project docs/Markdown context files/` (a sibling directory, **not** part of the Solace repository itself): `SOLACE README.md`, `PRD.md`, `PROJECT OVERVIEW.md`, `FEATURE_SPECS.md`, `ARCHITECTURE.md`, `AI_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `TECH_STACK.md`, `MVP_CHECKLIST.md`, `ROADMAP.md`, `PROMPT_LIBRARY.md`, `DECISIONS.md`, `CODING_STANDARDS.md`, `CONTRIBUTING.md`, `ENVIRONMENT.md`, `DEPLOYMENT.md`, `TESTING_STRATEGY.md`, `SECURITY.md`, `AI_SPEC.md`, `CURRENT_CODEBASE.md`. These are intentionally terse/outline-level documents, not fully fleshed-out specs — several sections below note where the intended doc gives only a one-line signal (e.g. a table name or a checkbox) rather than detailed requirements.

Two of these files (`CURRENT_CODEBASE.md`, `PROJECT OVERVIEW.md`) explicitly instruct that the existing Lovable-originated codebase is the foundation to build on, not to be discarded — that framing is respected throughout this analysis; nothing here recommends a rewrite.

---

## Status Legend

- **COMPLETE** — intended functionality is verifiably implemented and reachable by a user.
- **PARTIALLY IMPLEMENTED** — some of the intended functionality exists and is verifiable, but meaningful pieces are missing, unreachable, or diverge from spec.
- **NOT IMPLEMENTED** — no verifiable implementation exists, or what exists does not fulfill the intended functionality's actual purpose.
- **NEEDS REFACTOR** — functionality exists and largely works, but its current implementation actively conflicts with a stated architectural/engineering rule (e.g. hardcoded prompts where a prompt library is mandated) such that building on top of it as-is would compound the violation.
- **UNKNOWN** — cannot be verified from the repository (typically because it depends on Supabase Cloud dashboard configuration not captured in any committed file).

---

## 1. Authentication

**Intended functionality** (`FEATURE_SPECS.md` §1, `MVP_CHECKLIST.md`, `SECURITY.md`): email/password auth, OAuth (Google **and Apple**), password reset, email verification, session management, protected routes, JWT-based sessions, RLS, login <2s.

**Current implementation**: Email/password sign-up/sign-in/reset via Supabase Auth (`src/routes/auth.tsx`); Google OAuth only, currently mid-migration from a Lovable-brokered flow (`src/integrations/lovable/index.ts`) to native `supabase.auth.signInWithOAuth` (tracked in `docs/LOVABLE_MIGRATION_PLAN.md`); protected routes via `_authenticated/route.tsx`'s `beforeLoad` guard; JWT validated server-side per-request in `src/integrations/supabase/auth-middleware.ts`; RLS enforced on every table (`docs/DATABASE_DOCUMENTATION.md` §10). `emailRedirectTo` is set on sign-up, consistent with Supabase's standard confirmation-link flow — verified in code (`src/routes/auth.tsx:57`).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/auth.tsx`, `src/routes/reset-password.tsx`, `src/routes/_authenticated/route.tsx`, `src/integrations/supabase/{client.ts,auth-middleware.ts,auth-attacher.ts}`, `src/integrations/lovable/index.ts`.

**Missing functionality**: Apple OAuth — the Lovable wrapper's type signature accepts `"apple"` as a provider (`src/integrations/lovable/index.ts:14`), but no UI button or call site exists anywhere in `auth.tsx`; it is not implemented, only type-plumbed. Whether Supabase's email-confirmation requirement is actually turned on for this project is **UNKNOWN** — that's a dashboard setting outside the repo (`docs/DATABASE_DOCUMENTATION.md` §9).

**Technical debt**: Google OAuth is mid-migration (two code paths existed in this session: the Lovable broker being replaced by native Supabase OAuth per `docs/LOVABLE_MIGRATION_PLAN.md` Phase 2, not yet completed).

**Dependencies**: Supabase Cloud project configuration (OAuth provider setup, email templates) — outside repo control.

**Recommended next action**: Finish the already-planned Google OAuth migration; add an Apple OAuth button using the same native `supabase.auth.signInWithOAuth({ provider: "apple" })` pattern once Google's migration is validated; confirm the Supabase dashboard's email-confirmation setting matches intent.

---

## 2. User Profile

**Intended functionality** (`MVP_CHECKLIST.md`, `FEATURE_SPECS.md`): profile page, edit profile, user preferences, avatar upload.

**Current implementation**: `src/routes/_authenticated/settings.tsx` provides edit access to `preferred_name`, `ai_tone`, `reminder_time`, plus a dark-mode toggle and data export/delete. No avatar/photo upload exists anywhere — confirmed via grep: the only `avatar` match in `src/` is the generic unused shadcn `components/ui/avatar.tsx` primitive, not a feature; no Supabase Storage bucket exists (`docs/DATABASE_DOCUMENTATION.md` §12).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/_authenticated/settings.tsx`, `src/routes/onboarding.tsx` (initial profile capture), `supabase/migrations/20260714213314_...sql` (`profiles` table).

**Missing functionality**: Avatar upload (no Storage bucket, no upload UI, no `avatar_url` column). `age`, `experience`, and `goals` are captured at onboarding but have no edit path in Settings — a user cannot revise them post-onboarding.

**Technical debt**: None specific to this capability beyond the dead `streak`/`last_check_in` columns already documented in `docs/DATABASE_DOCUMENTATION.md` §17.

**Dependencies**: Avatar upload requires a new Supabase Storage bucket + policy (infrastructure not yet present).

**Recommended next action**: Add avatar upload (bucket + policy + UI) if prioritized for MVP; extend Settings to cover `age`/`experience`/`goals` editing.

---

## 3. Dashboard

**Intended functionality** (`FEATURE_SPECS.md` §2): personalized greeting, quick actions, daily summary, progress cards — specifically mood summary, habit progress, AI recommendations, recent journal, goal progress, weekly insights.

**Current implementation**: `src/routes/_authenticated/dashboard.tsx` provides a personalized greeting, a rotating affirmation, a 10-point quick mood check-in, a 14-day mood trend chart, and 3 quick-action links (Coach/Exercises/Journal).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/_authenticated/dashboard.tsx`.

**Missing functionality**: Of the 6 components `FEATURE_SPECS.md` names for the dashboard, only "mood summary" is genuinely present. **Habit progress, AI recommendations, recent journal, goal progress, and weekly insights are all absent from the dashboard** — notably, `getWeeklyInsights` and the interventions/prediction analytics backends already exist elsewhere in the codebase (`docs/DATA_FLOW.md` §9) but are never surfaced here.

**Technical debt**: None new — this is a pure feature gap, not broken code.

**Dependencies**: Recommendation Engine (§12) and Goal Tracking (§9) need to exist in some reachable form before the dashboard can show them.

**Recommended next action**: Wire the dashboard to the already-built `getWeeklyInsights` and (once built) recommendation output first — this is the lowest-effort way to close most of the gap, since the backend work already exists for at least one of the five missing cards.

---

## 4. AI Chat

**Intended functionality** (`FEATURE_SPECS.md` §7, `MVP_CHECKLIST.md`, `ARCHITECTURE.md`, `AI_SPEC.md`): chat interface, streaming responses, persistent conversations, memory retrieval, context awareness, error handling; workflow `User Message → Memory Retrieval → Prompt Builder → OpenAI → Memory Update → Response`; `DECISIONS.md` ADR-003 specifies the **OpenAI Responses API** specifically, reasoned as supporting "modern agent workflows."

**Current implementation**: `sendCoachMessage` (`src/features/coach/functions.ts`) implements a workflow that structurally matches the intended one — user message → parallel memory/profile retrieval → prompt assembly → LLM call → message persistence → background memory/graph/profile update — documented in full in `docs/AI_FLOW.md`. The LLM provider is **Google Gemini**, called directly via `src/ai/gateway.ts`, not OpenAI. Responses are not streamed — `chatText` awaits the full completion before returning (verified: no `ReadableStream`/`getReader`/`stream: true` usage anywhere in `src/`).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/features/coach/functions.ts`, `src/routes/_authenticated/coach.{index,$id}.tsx`, `src/ai/gateway.ts`, `src/ai/prompts/cbt.ts`, `src/services/coach/crisis.ts`.

**Missing functionality**: Streaming responses (spec'd in `MVP_CHECKLIST.md`). A discrete "Prompt Builder" module does not exist — the message array is assembled inline inside `sendCoachMessage` rather than as a separable, testable unit.

**Technical debt**: The provider discrepancy (Gemini vs. spec'd OpenAI) is a direct conflict with `DECISIONS.md` ADR-003. No agent/tool-use workflow exists at all — the "modern agent workflows" rationale behind ADR-003 is unmet regardless of provider. The primary chat call already uses the migrated Gemini path in `ai/gateway.ts`, while the background memory/graph/profile-update calls inside the same request still hit the old Lovable AI Gateway directly (`docs/AI_FLOW.md` §7) — two providers active in one request.

**Dependencies**: A provider decision (stay on Gemini vs. migrate to OpenAI per ADR-003) blocks resolving the ADR conflict; streaming requires new plumbing through the TanStack Start server-fn boundary.

**Recommended next action**: **Discrepancy for explicit resolution**: either update `DECISIONS.md` to reflect the actual Gemini choice, or treat the OpenAI requirement as still-binding and plan a provider migration — this analysis does not resolve which is correct, only that the two currently disagree. Independently of that, finish consolidating the 3 straggler AI call sites onto one provider (already tracked in `docs/LOVABLE_MIGRATION_PLAN.md`) before adding streaming or agent workflows.

---

## 5. Conversation History

**Intended functionality** (`MVP_CHECKLIST.md`, `FEATURE_SPECS.md` §7): persistent conversations, retrievable history.

**Current implementation**: `ai_conversations`/`ai_messages` tables (full schema in `docs/DATABASE_DOCUMENTATION.md`); `coach.index.tsx` lists all threads ordered by recency with create/delete; `coach.$id.tsx` loads and renders a thread's full message history (`.limit(40)`) and supports clearing a conversation.

**Status**: **COMPLETE**

**Relevant files**: `src/features/coach/functions.ts` (`listConversations`, `createConversation`, `listMessages`, `deleteConversation`, `clearMessages`), `src/routes/_authenticated/coach.{index,$id}.tsx`.

**Missing functionality**: No search/filter across conversation history (not explicitly required by the intended docs, so not counted against this capability's status, but worth noting as a natural extension).

**Technical debt**: History is capped at the most recent 40 messages per request with no summarization — long threads truncate older context silently (`docs/AI_FLOW.md` §14).

**Dependencies**: None — this capability doesn't block or get blocked by anything else.

**Recommended next action**: No action required for MVP parity; consider summarization if long-conversation truncation becomes a real user-facing issue.

---

## 6. Journaling

**Intended functionality** (`FEATURE_SPECS.md` §3, `MVP_CHECKLIST.md`): create, edit, delete, history, search, AI summary; AI features specifically: emotion analysis, topic extraction, reflection generation, long-term memory updates.

**Current implementation**: `src/routes/_authenticated/journal.tsx` supports create, delete, and chronological listing with static (non-AI) writing prompts. No edit mutation exists in this file (contrast with `thought-records.tsx`, which does support edit-in-place — the pattern exists elsewhere in the codebase but wasn't applied here). No search. Zero AI involvement: `journal_entries.themes` and `detected_mood` columns exist in the schema (suggesting this was planned) but are never written by any code path (`docs/DATABASE_DOCUMENTATION.md` §17), and journaling never triggers the memory-extraction pipeline the way coach messages do (`docs/AI_FLOW.md` §1 confirms journaling has zero AI entry points).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/_authenticated/journal.tsx`, `supabase/migrations/20260714213314_...sql` (`journal_entries` table).

**Missing functionality**: Edit, search, AI summary, emotion analysis, topic extraction, reflection generation, memory updates from journal content — 7 of the 10 spec'd sub-features are absent.

**Technical debt**: Two dead columns (`themes`, `detected_mood`) sitting unused in the schema, which is itself worth noting as evidence the AI features were planned but never wired up.

**Dependencies**: A "Journal Analysis Prompt" (see §16, AI Prompt Architecture) needs to exist before any of the AI features can be added; edit/search are independent, low-effort additions that don't depend on anything else.

**Recommended next action**: Add edit (reuse the `thought-records.tsx` pattern already in the codebase) and search first — no new infrastructure needed. AI features should wait for the centralized prompt library (§16) to avoid adding a 5th hardcoded prompt location.

---

## 7. Mood Tracking

**Intended functionality** (`FEATURE_SPECS.md` §4, `MVP_CHECKLIST.md`): daily logging, history, trend charts, mood calendar, emotional insights; AI: pattern detection, trigger identification, emotional summaries.

**Current implementation**: `src/routes/_authenticated/mood.tsx` provides full logging (mood/energy/sleep/stress/emotions/notes), a 29-day history query, a 14-day trend line chart, and a top-emotions bar chart (both client-computed, non-AI, via Recharts). A quick 1-tap variant exists on the Dashboard.

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/_authenticated/mood.tsx`, `src/routes/_authenticated/dashboard.tsx`, `supabase/migrations/.../predict_bad_days_by_dow`, `predict_seasonal_mood`, `predict_sleep_mood_correlation` (RPCs).

**Missing functionality**: No mood calendar view (only a line chart). No AI-generated emotional insights, pattern detection, or trigger identification reachable by a user — the SQL RPCs that could power this (`predict_bad_days_by_dow`, etc.) exist and compute real aggregates, but `docs/DATA_FLOW.md` §9b confirms no route in the app calls `computePredictions` at all.

**Technical debt**: The prediction backend is fully built and unconsumed — this is "sunk," reachable functionality, not missing code.

**Dependencies**: A UI surface (a new route, or wiring into `/mood` or `/insights`) is the only thing missing to close the "emotional insights" gap — no new backend work is required.

**Recommended next action**: Wire `computePredictions`/`listPredictionSnapshots` into either the Mood page or `/insights` — this is one of the cheapest gaps to close in the entire analysis, since the hard part (the SQL) is already done.

---

## 8. Habit Tracking

**Intended functionality** (`FEATURE_SPECS.md` §5, `MVP_CHECKLIST.md`): create, daily completion, streaks, statistics/analytics, categories; AI: habit suggestions, missed-habit analysis, personalized coaching.

**Current implementation**: `src/routes/_authenticated/habits.tsx` supports creating habits (with 7 suggested defaults), a 7-day toggle grid for daily completion, and archiving (soft-delete).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/_authenticated/habits.tsx`, `supabase/migrations/20260714213314_...sql` (`habits`, `habit_logs` tables).

**Missing functionality**: No streak computation or display anywhere (the 7-day grid shows completion but never counts a current/longest streak). No habit categories (the `icon` column exists but is never set by the UI — `docs/DATABASE_DOCUMENTATION.md` §17). No statistics/analytics view. No AI suggestions, missed-habit analysis, or coaching — no "Habit Coach Prompt" exists anywhere in the codebase.

**Technical debt**: `target_per_week` and `icon` columns are effectively dead (defaults only, never set by any user action).

**Dependencies**: Streak computation is derivable entirely from existing `habit_logs` data — no schema change needed. A "Habit Coach Prompt" (§16) is a prerequisite for the AI sub-features.

**Recommended next action**: Add client- or server-computed streaks first (no new infra); defer AI coaching until the prompt library exists.

---

## 9. Goal Tracking

**Intended functionality** (`PRD.md`, `FEATURE_SPECS.md` §6, `MVP_CHECKLIST.md`, `ROADMAP.md` Phase 3): SMART goals, milestones, progress updates, deadlines, completion tracking, goal dashboard; AI: goal recommendations, progress analysis, weekly planning ("Goal Coaching Prompt" in `PROMPT_LIBRARY.md`). `DATABASE_SCHEMA.md` specifies dedicated `goals` and `goal_progress` tables.

**Current implementation**: `profiles.goals` is a `text[]` column populated **once**, during onboarding, from a fixed 10-item checklist (`src/routes/onboarding.tsx`). No other route reads it (confirmed by grep in `docs/DATA_FLOW.md` §7 — "goals is never read again by any other screen"). No `goals` or `goal_progress` table exists in any migration.

**Status**: **NOT IMPLEMENTED**

**Relevant files**: `src/routes/onboarding.tsx` (the only file touching `profiles.goals`).

**Missing functionality**: Effectively everything the spec asks for — SMART goals, milestones, progress updates, deadlines, a goal dashboard, and all AI coaching are entirely absent. What exists is a one-time preference capture, not a tracking feature.

**Technical debt**: None to speak of, since there's no implementation to accumulate debt in — this is a clean-slate gap.

**Dependencies**: New tables (`goals`, `goal_progress` or equivalent) are required — this is schema work, not just code. Recommendation Engine (§12) and Dashboard goal cards (§3) both depend on this existing first.

**Recommended next action**: This is one of the largest true gaps in the analysis (explicitly named in `PRD.md`'s MVP list) and a dependency root for two other capabilities — prioritize accordingly. Design a minimal `goals`/`goal_progress` schema addition (not created as part of this analysis, per instructions) before building the UI.

---

## 10. Memory Engine

**Intended functionality** (`FEATURE_SPECS.md` §8, `AI_ARCHITECTURE.md`, `MVP_CHECKLIST.md`): store memories, retrieve relevant memories, merge duplicates, score importance, forget irrelevant information (pruning); MVP checklist adds: extraction, embeddings generation, storage, semantic search, ranking, updates, pruning.

**Current implementation**: This is one of the most fully-built subsystems in the app, documented exhaustively in `docs/AI_FLOW.md` §4–9. Extraction (`src/memory/extractor.ts`), embedding generation (`src/ai/gateway.ts:embed`), storage with dedup-by-similarity (`src/memory/service.ts:remember`), pgvector semantic search (`match_memories` RPC), and importance-weighted reranking at retrieval time (`src/memory/retrieval.ts`) are all implemented and reachable via the coach flow.

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/memory/{service,repository,retrieval,extractor,embeddings,types}.ts`, `src/features/memory/functions.ts`, `supabase/migrations/20260716193926_...sql`.

**Missing functionality**: **Pruning/forgetting is not implemented.** The `archived` column exists on `memories` and the manual `updateMemory` server function can set it, but nothing in the app ever sets it automatically — there is no decay, no expiry, no low-value-memory cleanup job. "Merge duplicate memories" is partially covered (near-duplicate detection at write time bumps importance rather than truly merging content — `docs/AI_FLOW.md` §9).

**Technical debt**: The extraction step (`src/memory/extractor.ts`) still calls the old Lovable AI Gateway directly rather than the migrated `ai/gateway.ts` used by retrieval/embedding — the same two-provider inconsistency noted in §4, specific to this subsystem's write path.

**Dependencies**: None blocking — pruning can be added independently of other work.

**Recommended next action**: Finish the AI-gateway consolidation (already planned) before adding pruning, so pruning logic doesn't need to account for two different extraction providers.

---

## 11. Embeddings / Semantic Retrieval

**Intended functionality** (`AI_ARCHITECTURE.md`: "Embeddings — Semantic retrieval" as its own system; `TECH_STACK.md`/`SOLACE README.md`: RAG; `DATABASE_SCHEMA.md`: a dedicated `embeddings` table).

**Current implementation**: Embeddings are generated via Gemini (`ai/gateway.ts:embed`) and stored as a `vector(3072)` **column directly on the `memories` table**, not a separate table. Retrieval uses a pgvector HNSW index and the `match_memories` SQL function (`docs/DATABASE_DOCUMENTATION.md` §6 in the earlier database doc / `docs/AI_FLOW.md` §6).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/ai/gateway.ts`, `src/memory/repository.ts`, `supabase/migrations/20260716193926_...sql`.

**Missing functionality / discrepancy**: **`DATABASE_SCHEMA.md` specifies embeddings as their own table; the actual implementation embeds the vector as a column on `memories`.** This is a genuine architecture-level disagreement between spec and implementation, not just a naming difference — a separate `embeddings` table would typically support embedding multiple content types (journal entries, goals, etc.) independently of the `memories` table's own lifecycle, which the current design doesn't allow for. Semantic retrieval currently powers **only** the coach's memory lookup — it is not applied to journal entries, mood entries, or any other content type, despite `TECH_STACK.md` describing RAG as a platform-wide capability.

**Technical debt**: None beyond what's already noted in §10.

**Dependencies**: Extending RAG to journals/goals would require either broadening `memories` to embed more content types (reusing the current design) or introducing the spec'd separate `embeddings` table (a schema decision, not yet made).

**Recommended next action**: **Discrepancy for explicit resolution**: decide whether the column-on-`memories` design is being formally adopted going forward (update `DATABASE_SCHEMA.md`) or whether a dedicated `embeddings` table should be introduced before RAG is extended to more content types.

---

## 12. Recommendation Engine

**Intended functionality** (`FEATURE_SPECS.md` §9, `PROMPT_LIBRARY.md`'s "Recommendation Prompt", `MVP_CHECKLIST.md`): inputs = mood, goals, habits, journals, conversations; outputs = 3 personalized actions, ranked by expected impact, with stated reasoning; also habit suggestions, goal suggestions, reflection prompts, wellness interventions.

**Current implementation**: The only thing in the codebase that could be mistaken for this is `interventionService.analytics().topRecommendations` (`src/services/interventions/service.ts`) — a **deterministic SQL ranking** of past `intervention_logs` rows (`rank_score = avg_effectiveness + avg_mood_delta − avg_stress_delta − avg_recovery_minutes/60`), with no LLM call, no reasoning text, and inputs limited to intervention-log history only (no mood, goals, journals, or conversations considered). Per `docs/DATA_FLOW.md` §8, **no route in the app calls this at all** — it has zero UI consumer.

**Status**: **NOT IMPLEMENTED**

**Relevant files**: `src/services/interventions/{service,repository,types}.ts`, `src/features/interventions/functions.ts` (backend exists; no consuming route).

**Missing functionality**: Everything the spec actually asks for. No "Recommendation Prompt" exists anywhere in `src/ai/prompts/` or inline in any feature function. The thing that superficially shares the name ("recommendations") is a different concept (retrospective effectiveness ranking of logged interventions) serving a different purpose, and isn't even reachable by a user today.

**Technical debt**: None to carry forward — building the real feature doesn't require touching `interventionService` at all; it can remain as-is for its own (different) purpose, or be retired if redundant once a real recommendation engine exists.

**Dependencies**: Goal Tracking (§9) needs to exist for "goals" to be a valid input, per spec. The centralized prompt library (§16) should exist before adding a "Recommendation Prompt."

**Recommended next action**: Treat this as new-feature work, not a refactor of `interventionService`. Design the Recommendation Prompt (per `PROMPT_LIBRARY.md`'s exact spec: 3 ranked actions with reasoning, from mood+goals+habits+journals+conversations) after Goal Tracking exists.

---

## 13. Weekly Reflections

**Intended functionality** (`PROMPT_LIBRARY.md`'s "Weekly Reflection Prompt": wins, challenges, mood trends, habit performance, goal progress, positive reinforcement, actionable suggestions; `MVP_CHECKLIST.md`/`FEATURE_SPECS.md`: weekly reports, AI journal summary; `DATABASE_SCHEMA.md` implies persistence via a `weekly_reports` table).

**Current implementation**: `getWeeklyInsights` (`src/features/insights/functions.ts`), reachable at `/insights`, aggregates the last 7 days of mood/journal/thought-record/exercise data and generates `{wins, reflect, focus, goal}` via a Gemini call. This is genuinely one of the better-covered capabilities in the app — it is real, AI-driven, and user-reachable.

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/features/insights/functions.ts`, `src/routes/_authenticated/insights.tsx`.

**Missing functionality**: The spec's "habit performance" and "goal progress" sections are absent from the summarized data — the aggregation pulls from `mood_entries`, `journal_entries`, `thought_records`, and `exercise_progress`, but never from `habits`/`habit_logs`. No persistence (no `weekly_reports` table — every visit recomputes from scratch, confirmed in `docs/DATABASE_DOCUMENTATION.md` §17). No monthly variant.

**Technical debt**: None significant — this is a working feature with scope gaps, not broken code.

**Dependencies**: Habit-performance inclusion is independent, low-effort (habit data already exists). Goal-progress inclusion depends on Goal Tracking (§9) existing first.

**Recommended next action**: Add habit-completion data into the existing aggregation (cheap, no new infra); defer goal-progress inclusion until §9 lands; decide on persistence (a `weekly_reports` table) if historical report browsing is desired.

---

## 14. Analytics

**Intended functionality** (`FEATURE_SPECS.md` §10, `MVP_CHECKLIST.md`): weekly reports, monthly summaries, habit statistics, mood trends, goal completion, AI-generated insights.

**Current implementation**: Mood trend/emotion charts on `/mood` (client-computed, non-AI). Weekly Insights (§13, AI-driven, reachable). Prediction analytics (`predictionService` — bad days, seasonal mood, sleep correlation, work stress) and graph analytics (`graphService` — top triggers/distortions/moods/interventions) are both fully built with real SQL aggregation but **zero UI consumers** (`docs/DATA_FLOW.md` §9b, independently reconfirmed in `docs/DATABASE_DOCUMENTATION.md` §17 point 10).

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/routes/_authenticated/mood.tsx`, `src/features/insights/functions.ts`, `src/services/{prediction,graph}/*`, `src/features/{prediction,graph}/functions.ts`.

**Missing functionality**: Monthly summaries (none exist — the seasonal-mood RPC computes monthly aggregates but nothing surfaces it). Habit statistics (none — see §8). Goal completion analytics (none — see §9). The most "AI-generated insights"-like capability the spec asks for (prediction analytics) exists in full but is unreachable.

**Technical debt**: Same unconsumed-backend pattern as §7 and §12 — real, working SQL exists behind features that were never wired to a route.

**Dependencies**: Habit/goal analytics depend on §8/§9 respectively for meaningful data to analyze.

**Recommended next action**: Same as §7 — wiring `computePredictions`/`getGraphAnalytics` into a UI is the cheapest way to close a large chunk of this gap, since the backend work is done.

---

## 15. Notifications

**Intended functionality** (`MVP_CHECKLIST.md`, `FEATURE_SPECS.md`, `PROMPT_LIBRARY.md`'s "Notification Prompt": personalized, positive, actionable, <120 characters, context-aware, never repetitive): reminder system, habit reminders, reflection reminders, AI-generated notifications.

**Current implementation**: `profiles.reminder_time` is captured during onboarding and editable in Settings — but confirmed by grep, **there is no delivery mechanism of any kind**: no push notification integration, no email/SMS reminder service, no scheduled job/cron, and no in-app notification center. `sonner` toasts exist in the app, but those are transient UI feedback for the user's own actions (e.g. "Mood logged 🌱"), not the proactive reminder/notification system the spec describes.

**Status**: **NOT IMPLEMENTED**

**Relevant files**: `profiles.reminder_time` column only (`supabase/migrations/20260714213314_...sql`); `src/routes/_authenticated/settings.tsx` and `onboarding.tsx` (capture the value, nothing consumes it).

**Missing functionality**: The entire feature — reminder delivery, habit reminders, reflection reminders, and any Notification-Prompt-driven content generation.

**Technical debt**: `reminder_time` is captured with no consumer, structurally identical to the dead-column pattern already documented for `streak`/`last_check_in` in `docs/DATABASE_DOCUMENTATION.md` §17.

**Dependencies**: Requires new infrastructure entirely — a scheduler (cron/edge function), a delivery channel (push and/or email), and (if AI-generated) the Notification Prompt from the prompt library.

**Recommended next action**: Scope this as new infrastructure work, not incremental code — start with the simplest viable channel (e.g. email reminders via a scheduled job) before considering push notifications.

---

## 16. AI Prompt Architecture

**Intended functionality** (`PROMPT_LIBRARY.md`): a **centralized prompt library**, explicitly stating _"Never hardcode prompts directly into application code."_ Twelve named prompts are specified: System, Conversation, Memory Extraction, User Profile, Weekly Reflection, Recommendation, Journal Analysis, Mood Analysis, Goal Coaching, Habit Coach, Reflection, Notification — each with stated engineering principles (use retrieved memories, minimize hallucination, prefer structured/JSON output, respect privacy).

**Current implementation**: 5 prompts exist across the codebase, **every one hardcoded as a TypeScript string constant directly inside application files**: `CBT_SYSTEM_PROMPT` (`src/ai/prompts/cbt.ts` — the one prompt that at least lives in a dedicated `prompts/` directory), the memory-extraction `SYSTEM` constant (`src/memory/extractor.ts`), the graph-extraction `SYSTEM` constant (`src/services/graph/extractor.ts` — not present in the spec's prompt list at all, a CBT/graph-specific addition beyond the intended design), the profile-delta `SYSTEM` constant (`src/services/profile/updater.ts`), and the weekly-insights `system` constant (inline inside `src/features/insights/functions.ts`, not even factored into its own file).

**Status**: **NEEDS REFACTOR**

**Relevant files**: `src/ai/prompts/cbt.ts`, `src/memory/extractor.ts`, `src/services/graph/extractor.ts`, `src/services/profile/updater.ts`, `src/features/insights/functions.ts`.

**Missing functionality**: 7 of the 12 spec'd prompts are entirely absent: **Recommendation, Journal Analysis, Mood Analysis, Goal Coaching, Habit Coach, standalone Reflection, Notification.** (The "Conversation Prompt" and "User Profile Prompt" are loosely covered by the coach's inline message assembly and the profile-delta prompt respectively, but neither is a discrete, reusable module.)

**Technical debt**: This capability is classified **NEEDS REFACTOR** rather than merely "partial" because the existing prompts don't just fall short of the spec's _content_ — their _location_ directly contradicts the spec's explicit architectural rule. Adding any of the 7 missing prompts using the current pattern (another hardcoded constant in another file) would compound the violation rather than resolve it.

**Dependencies**: This is a prerequisite for cleanly building §6 (Journal AI), §7 (Mood AI), §8 (Habit AI), §9 (Goal Coaching), §12 (Recommendation Engine), and §15 (Notification content) — all of them need a new prompt, and all of them are better served by fixing this first.

**Recommended next action**: Establish a single prompt-library module (e.g. `src/ai/prompts/`, extending the existing but underused directory) before adding any new AI-driven feature — this is the single highest-leverage refactor in this entire analysis given how many other gaps depend on it.

---

## 17. Database Architecture

**Intended functionality** (`ARCHITECTURE.md`, `TECH_STACK.md`, `DATABASE_SCHEMA.md`): Supabase + PostgreSQL + Storage + Edge Functions; a 15-table schema: `profiles`, `journal_entries`, `mood_logs`, `habits`, `habit_logs`, `goals`, `goal_progress`, `chat_sessions`, `chat_messages`, `conversation_memory`, `embeddings`, `recommendations`, `notifications`, `weekly_reports`, `analytics`.

**Current implementation**: Supabase + PostgreSQL, verified thoroughly in `docs/DATABASE_DOCUMENTATION.md`. **No Storage buckets, no Supabase Edge Functions** — all server-side logic runs inside the TanStack Start server instead (`src/features/*/functions.ts`), not as Supabase Edge Functions. The actual schema has 15 tables too, but a substantially different set: `profiles`, `mood_entries`, `journal_entries`, `thought_records`, `habits`, `habit_logs`, `exercise_progress`, `ai_conversations`, `ai_messages`, `memories`, `eg_nodes`, `eg_edges`, `user_profile_insights`, `intervention_logs`, `prediction_snapshots`.

**Status**: **NEEDS REFACTOR**

**Relevant files**: `supabase/migrations/*.sql` (7 files), `src/integrations/supabase/*`.

**Missing functionality / discrepancies** (explicit, table-by-table):

- **Naming differences for conceptually-matching tables**: `mood_logs` (spec) vs. `mood_entries` (actual); `chat_sessions`/`chat_messages` (spec) vs. `ai_conversations`/`ai_messages` (actual); `conversation_memory` (spec) vs. `memories` (actual — broader scope, not conversation-only); `embeddings` as a separate table (spec) vs. an `embedding` column on `memories` (actual — see §11).
- **Tables the spec requires that don't exist**: `goals`, `goal_progress` (§9), `recommendations` (§12), `notifications` (§15), `weekly_reports` (§13), `analytics` (as a dedicated table — the closest analog, `prediction_snapshots`, has a different shape and purpose).
- **Tables the actual implementation has that the spec doesn't mention**: `thought_records`, `exercise_progress`, `eg_nodes`, `eg_edges`, `user_profile_insights`, `intervention_logs`, `prediction_snapshots` — these represent CBT-specific and emotional-graph tooling that goes beyond the generic "Personal Intelligence Platform" schema the intended docs describe. This is not necessarily a problem (the current app is more clinically specialized than the generic spec), but it is a real divergence worth naming.
- **No Storage, no Edge Functions**, both named in `ARCHITECTURE.md`/`TECH_STACK.md`.

**Technical debt**: `docs/DATABASE_DOCUMENTATION.md` §17 documents 16 specific findings (dead columns, missing CHECK constraints on UI-restricted ranges, unconstrained soft-references, etc.) — not repeated here in full; see that document.

**Dependencies**: This capability underlies almost everything else in this analysis — Goal Tracking, Recommendation Engine, Notifications, and persisted Weekly Reports all need schema additions here first.

**Recommended next action**: **Discrepancy for explicit resolution**: decide whether the intended `DATABASE_SCHEMA.md` should be updated to reflect the CBT-specialized direction the implementation has actually taken (renaming/reconciling the overlapping tables), or whether the implementation should converge toward the spec's generic naming/shape. Either way, the missing tables (`goals`, `goal_progress`, `recommendations`, `notifications`, `weekly_reports`) need to be added as new migrations when their respective features are built — not created as part of this analysis.

---

## 18. Security

**Intended functionality** (`SECURITY.md`): auth via Supabase Auth, RLS, environment variables only for secrets (no secrets in source), input validation on everything, rate limiting on AI endpoints, encryption of sensitive data, least privilege, audit logs, secure API keys.

**Current implementation**: Supabase Auth ✓ and RLS ✓ are both genuinely solid — every table has RLS enabled with an ownership policy, verified exhaustively in `docs/DATABASE_DOCUMENTATION.md` §10. Input validation exists via Zod on every server-fn (`features/*/functions.ts`), but the 11 routes using direct client access (`docs/DATA_FLOW.md`) have no equivalent server-side validation layer, relying on RLS alone.

**Status**: **PARTIALLY IMPLEMENTED**

**Relevant files**: `src/integrations/supabase/auth-middleware.ts`, every `supabase/migrations/*.sql` RLS policy, `src/features/*/functions.ts` (Zod validators).

**Missing functionality**: **Rate limiting on AI endpoints — confirmed absent** (grep for "rate.?limit" across `src/` returns nothing). **Audit logging — confirmed absent** (grep for "audit" returns nothing). Encryption of sensitive data beyond Supabase's own at-rest storage is **UNKNOWN** (no application-layer encryption code exists, but whether Supabase Cloud's platform-level encryption satisfies the spec's intent can't be determined from this repo).

**Technical debt**: `.env` is committed to the repository (already flagged in `docs/LOVABLE_MIGRATION_PLAN.md`), which directly conflicts with "environment variables only... no secrets in source code" — the values in it are a publishable key (intentionally public-safe by Supabase's design), but the pattern of committing `.env` itself is the violation, since any future addition of a real secret to that file would ship it. `service_role` grants exist on every table with no verified consumer (`docs/DATABASE_DOCUMENTATION.md` §1) — a minor least-privilege deviation (unused elevated access, not actively exploited, but present).

**Dependencies**: None blocking — each missing control (rate limiting, audit logging) can be added independently.

**Recommended next action**: Given AI endpoints are the most expensive/abusable surface in the app, rate limiting is the highest-priority security gap; stop committing `.env` (rotate the key as a precaution) as a near-zero-effort fix.

---

## 19. Testing

**Intended functionality** (`TESTING_STRATEGY.md`): unit tests, component tests, integration tests, AI prompt tests, regression tests, performance tests, security tests, end-to-end tests — _"every feature should include tests before merge."_

**Current implementation**: None. Confirmed: no test runner (Vitest/Jest/Playwright/etc.) appears in `package.json` dependencies or devDependencies; no `__tests__` directories or `*.test.ts`/`*.spec.ts` files exist anywhere in `src/`.

**Status**: **NOT IMPLEMENTED**

**Relevant files**: N/A — none exist.

**Missing functionality**: All 8 test categories the spec names.

**Technical debt**: Every feature documented as "COMPLETE" or "PARTIALLY IMPLEMENTED" elsewhere in this analysis has been verified by direct code reading, not by any automated test — there is no regression safety net for any of the working functionality described above.

**Dependencies**: None blocking adoption — this can start independently of any other work item, though it's most valuable once applied to the highest-risk areas first (RLS policies, the AI pipeline, auth flows).

**Recommended next action**: Install a test runner and write a first pass covering the areas with the least room for silent failure: RLS policy behavior, the coach message flow's crisis-detection branch, and the memory-retrieval reranking logic.

---

## 20. Deployment

**Intended functionality** (`DEPLOYMENT.md`, `TECH_STACK.md`, `MVP_CHECKLIST.md`): Dev/Staging/Production environments; pipeline `GitHub → Vercel → Supabase → Monitoring`; CI/CD; rollback support.

**Current implementation**: None of this exists yet. Confirmed: no `vercel.json`, no `.github/workflows/*`, no `.husky/` directory, no monitoring/error-tracking service configured (the app's only error-reporting hook, `src/lib/lovable-error-reporting.ts`, is Lovable-specific and is being replaced with a plain `console.error` per `docs/LOVABLE_MIGRATION_PLAN.md` Phase 5 — not a monitoring service). The app previously relied on Lovable's own hosting/build tooling, which is mid-removal with no replacement deployment target yet chosen (`docs/LOVABLE_MIGRATION_PLAN.md` explicitly lists "Deployment target" as an open, undecided item).

**Status**: **NOT IMPLEMENTED**

**Relevant files**: N/A — none exist. (`vite.config.ts`, `package.json`, and `bunfig.toml` still reference Lovable's build tooling as of this writing.)

**Missing functionality**: Everything — environments, CI/CD, the Vercel pipeline specifically, monitoring, rollback.

**Technical debt**: The app is currently in a transitional state (mid-Lovable-removal) with no deployment target decided, which blocks setting up any of the spec'd pipeline until that decision is made.

**Dependencies**: Blocks nothing else in this analysis directly, but is itself blocked by finishing the Lovable build-tooling removal (`vite.config.ts` rewrite, `package.json` cleanup — tracked in `docs/LOVABLE_MIGRATION_PLAN.md` Phases 4–6).

**Recommended next action**: Finish the already-planned Lovable build-tooling removal first, then stand up the `GitHub → Vercel → Supabase` pipeline `DEPLOYMENT.md` specifies, plus a minimal CI workflow (lint/typecheck/build) as the first automated gate.

---

# Synthesis

## 1. MVP Completion Estimate by Feature

Estimated against each feature's own intended sub-requirements (not a codebase-wide percentage) — qualitative, not derived from a formula:

| Feature                         | Status                | Rough completion                                                                                                     |
| ------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Authentication                  | PARTIALLY IMPLEMENTED | ~75% (core flows solid; Apple OAuth + email-verification confirmation missing/unverified)                            |
| User Profile                    | PARTIALLY IMPLEMENTED | ~50% (edit/preferences work; avatar upload absent)                                                                   |
| Dashboard                       | PARTIALLY IMPLEMENTED | ~35% (1 of 6 spec'd components present)                                                                              |
| AI Chat                         | PARTIALLY IMPLEMENTED | ~65% (core loop works; streaming + provider/ADR conflict outstanding)                                                |
| Conversation History            | COMPLETE              | 100%                                                                                                                 |
| Journaling                      | PARTIALLY IMPLEMENTED | ~35% (CRUD-lite; zero AI features)                                                                                   |
| Mood Tracking                   | PARTIALLY IMPLEMENTED | ~55% (logging/charts solid; AI insights unwired)                                                                     |
| Habit Tracking                  | PARTIALLY IMPLEMENTED | ~40% (create/log work; no streaks, analytics, or AI)                                                                 |
| Goal Tracking                   | NOT IMPLEMENTED       | ~5% (a static onboarding field only)                                                                                 |
| Memory Engine                   | PARTIALLY IMPLEMENTED | ~80% (most complete subsystem; pruning missing)                                                                      |
| Embeddings / Semantic Retrieval | PARTIALLY IMPLEMENTED | ~60% (works for one use case; architecture diverges from spec, not extended elsewhere)                               |
| Recommendation Engine           | NOT IMPLEMENTED       | ~10% (a differently-scoped, unreachable backend exists)                                                              |
| Weekly Reflections              | PARTIALLY IMPLEMENTED | ~60% (real and reachable; missing habit/goal data + persistence)                                                     |
| Analytics                       | PARTIALLY IMPLEMENTED | ~40% (mood/weekly insights reachable; prediction/graph analytics built but unreachable; habit/goal analytics absent) |
| Notifications                   | NOT IMPLEMENTED       | 0% (field captured, nothing else exists)                                                                             |
| AI Prompt Architecture          | NEEDS REFACTOR        | ~35% (5 of 12 prompts exist, all mis-located per spec's own rule)                                                    |
| Database Architecture           | NEEDS REFACTOR        | ~60% (solid RLS/schema for what exists; several spec'd tables absent, naming diverges)                               |
| Security                        | PARTIALLY IMPLEMENTED | ~55% (Auth/RLS strong; rate limiting, audit logs absent)                                                             |
| Testing                         | NOT IMPLEMENTED       | 0%                                                                                                                   |
| Deployment                      | NOT IMPLEMENTED       | 0%                                                                                                                   |

## 2. Critical Blockers

Items that block or degrade multiple other capabilities if left unresolved:

1. **AI provider inconsistency** — `ai/gateway.ts` (Gemini) and the 3 legacy extractors (Lovable's gateway) are simultaneously active in the same coach turn (§4, §10). Blocks confidently building any new AI feature until it's resolved one way or the other.
2. **No deployment pipeline exists at all, and the current build is mid-migration off Lovable** — blocks shipping anything, including fixes to every other item in this list.
3. **Zero automated tests** — blocks safe iteration on an app whose most complex logic (AI pipeline, RLS, crisis detection) currently has no regression safety net.
4. **`.env` committed to the repository** — a standing security exposure independent of any feature work.

## 3. Architecture Blockers

Structural conditions that make specific future work harder until addressed:

1. **Prompts hardcoded inline across 5 files, no prompt-library module** (§16) — blocks cleanly adding any of the 7 missing prompts without further compounding the violation `PROMPT_LIBRARY.md` explicitly warns against.
2. **Two parallel data-access patterns** (direct-client vs. server-fn-mediated, `docs/DEPENDENCY_GRAPH.md`) — the 11 direct-client routes have no service/repository layer to hook AI or validation logic into without first adding one.
3. **Embeddings stored as a column, not a table** (§11) — blocks extending semantic retrieval to journals/goals without a schema decision.
4. **No goals/goal_progress schema** (§9) — blocks Recommendation Engine, Dashboard goal cards, and goal-inclusive Weekly Reflections/Analytics, all of which name goals as a required input.
5. **No Edge Functions, all logic in the TanStack Start server** — a real divergence from `ARCHITECTURE.md`, not necessarily wrong, but unresolved as a stated decision.

## 4. Features That Can Be Built Immediately

No refactor or new infrastructure required — the current architecture already supports these:

- Wire the Dashboard to the already-built `getWeeklyInsights` output (§3).
- Wire `computePredictions`/`getGraphAnalytics` into a UI surface (§7, §14) — the SQL work is done.
- Journal edit + search (§6) — the edit pattern already exists in `thought-records.tsx`.
- Habit streak computation (§8) — fully derivable from existing `habit_logs` data.
- Add habit-completion data into the existing Weekly Insights aggregation (§13).
- Stop committing `.env` / rotate the key (§18) — a near-zero-effort fix.

## 5. Features That Require Refactoring First

- **Any new AI-driven feature** (Journal AI, Mood AI, Habit Coach, Goal Coaching, Recommendation Engine, Notification content) should wait for the centralized prompt library (§16) — building on the current hardcoded-prompt pattern compounds a stated architectural violation.
- **Recommendation Engine** specifically also needs to be designed fresh, not adapted from `interventionService` (§12) — the existing code solves a different, narrower problem.
- **AI Chat's provider/ADR conflict** (§4) should be resolved (either update the ADR or migrate providers) before building agent workflows or streaming on top of the current Gemini integration.

## 6. Features That Require New Infrastructure

- **Notifications** (§15) — needs a scheduler and a delivery channel, neither of which exist.
- **Streaming AI responses** (§4) — needs new server-fn-to-client streaming plumbing.
- **Testing** (§19) — needs a test runner installed and configured from scratch.
- **CI/CD + Deployment** (§20) — needs GitHub Actions workflows, a hosting decision, and environment/secrets management from scratch.
- **Avatar upload** (§2) — needs a Supabase Storage bucket + policy, currently entirely absent.
- **Goal Tracking** (§9) — needs new database tables, not just new code.
- **Rate limiting** (§18) — needs a rate-limiting mechanism (middleware or external service), none exists today.

## 7. Recommended Implementation Order

1. **Stabilize the foundation**: finish the AI-provider consolidation (§4, §10), finish removing Lovable's build coupling, stand up a minimal deployment pipeline and CI (§20), rotate the exposed key (§18).
2. **Close the "immediately buildable" gaps** (§4 of this synthesis) — cheap wins that make the Dashboard and Analytics feel complete using work that already exists.
3. **Refactor the prompt architecture** (§16) — the highest-leverage single change, since 6+ other capabilities depend on it.
4. **Build Goal Tracking** (§9) — the largest true feature gap and a dependency root for Recommendations, Dashboard, and Analytics.
5. **Build the real Recommendation Engine** (§12) on top of the now-centralized prompts and now-existing goals data.
6. **Add remaining AI features** (Journal, Mood, Habit AI) using the same centralized prompts.
7. **Infrastructure-heavy items** (Notifications, Streaming, Testing depth, Avatar/Storage, Rate limiting) — schedule alongside or after the above based on team capacity, since none of them block each other.
8. **Post-MVP roadmap items** (`ROADMAP.md` Phases 5–6: voice, mobile, wearables, predictive AI, multi-agent) — not started, correctly out of scope until the above lands.

---

# Prioritized Work Items

**P0 = blocking · P1 = critical MVP · P2 = important MVP · P3 = post-MVP**

| #   | Priority | Item                                                                                                                             | Related section                  |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | P0       | Finish consolidating all AI call sites onto one provider (currently Gemini + Lovable's gateway simultaneously)                   | §4, §10                          |
| 2   | P0       | Decide and configure a real deployment target; finish removing Lovable build-tooling coupling (`vite.config.ts`, `package.json`) | §20                              |
| 3   | P0       | Stop committing `.env`; rotate the Supabase key as a precaution                                                                  | §18                              |
| 4   | P0       | Stand up minimal CI (lint/typecheck/build on every change)                                                                       | §20                              |
| 5   | P1       | Build a centralized AI prompt library module; migrate the 5 existing hardcoded prompts into it                                   | §16                              |
| 6   | P1       | Implement Goal Tracking end-to-end (schema, CRUD, UI)                                                                            | §9                               |
| 7   | P1       | Build a real LLM-driven Recommendation Engine per `PROMPT_LIBRARY.md`'s Recommendation Prompt                                    | §12                              |
| 8   | P1       | Wire Weekly Insights (and, once built, Recommendations) onto the Dashboard                                                       | §3                               |
| 9   | P1       | Add journal edit + search                                                                                                        | §6                               |
| 10  | P1       | Add Journal AI (emotion/topic extraction, populate `themes`/`detected_mood`)                                                     | §6                               |
| 11  | P1       | Wire prediction/graph analytics (mood pattern detection, triggers) into a reachable UI                                           | §7, §14                          |
| 12  | P1       | Add habit streak computation, habit analytics view, and a Habit Coach Prompt                                                     | §8                               |
| 13  | P1       | Add Apple OAuth                                                                                                                  | §1                               |
| 14  | P1       | Implement memory pruning/archival                                                                                                | §10                              |
| 15  | P1       | Deliver basic reminder notifications for the existing `reminder_time` field                                                      | §15                              |
| 16  | P2       | Add avatar upload (Storage bucket + policy + UI)                                                                                 | §2                               |
| 17  | P2       | Add streaming AI chat responses                                                                                                  | §4                               |
| 18  | P2       | Persist Weekly (and add Monthly) reports instead of compute-on-demand only                                                       | §13                              |
| 19  | P2       | Add rate limiting on AI endpoints                                                                                                | §18                              |
| 20  | P2       | Extend input validation to the direct-client (Pattern B) routes                                                                  | §18                              |
| 21  | P2       | Add audit logging for sensitive actions                                                                                          | §18                              |
| 22  | P2       | Install a test runner; write first tests for RLS, crisis detection, and memory reranking                                         | §19                              |
| 23  | P2       | Resolve the embeddings-architecture discrepancy (column vs. dedicated table) before extending RAG further                        | §11                              |
| 24  | P2       | Confirm/align Supabase email-verification setting with intended flow                                                             | §1                               |
| 25  | P3       | Voice conversations                                                                                                              | `ROADMAP.md` Phase 5             |
| 26  | P3       | Calendar integration                                                                                                             | `ROADMAP.md` Phase 5             |
| 27  | P3       | Apple Health / Google Fit / wearables integration                                                                                | `ROADMAP.md` Phase 5             |
| 28  | P3       | Offline mode                                                                                                                     | `MVP_CHECKLIST.md` stretch goals |
| 29  | P3       | Mobile apps (iOS/Android)                                                                                                        | `ROADMAP.md` Phase 5             |
| 30  | P3       | Multi-language support                                                                                                           | `MVP_CHECKLIST.md` stretch goals |
| 31  | P3       | Team/family accounts                                                                                                             | `MVP_CHECKLIST.md` stretch goals |
| 32  | P3       | Predictive intervention engine, advanced personalization, multi-agent orchestration                                              | `ROADMAP.md` Phase 6             |
| 33  | P3       | Public API                                                                                                                       | `MVP_CHECKLIST.md` stretch goals |
