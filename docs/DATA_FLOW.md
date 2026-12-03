# Solace — Data Flow

> **Status (2026-12-01): reference snapshot, not live truth.** Written Aug-Sep 2026 and verified against code at that time, before most of the Lovable removal. Where this disagrees with the code, the code wins. Known stale areas: Lovable OAuth / MCP / error-reporting descriptions (removed or scheduled for removal), the Supabase project ref (now `tplejimvmqwiotvdvzvj`), and any claim that generated Supabase types are current (46 `as never` casts exist). Refresh a section only when a task changes that subsystem; see `docs/ARCHITECTURE.md` for the maintained current-state summary.

This document traces the end-to-end data flow for each major feature, as currently implemented. Every flow below was verified against the actual route/service/repository code (not inferred). No redesign is proposed — where a feature is thinner than its name implies, or a documented backend has no UI consumer, that is stated plainly rather than glossed over.

---

## Cross-cutting: two request patterns in this codebase

Every flow below uses one of two patterns, and it matters which:

**Pattern A — Server-fn mediated** (Authentication's RPC calls, AI Chat, Weekly Insights): the browser calls a `createServerFn` in `src/features/*/functions.ts` via `useServerFn`. `attachSupabaseAuth` (client middleware, registered in `src/start.ts`) reads the current Supabase session and attaches `Authorization: Bearer <token>` to the RPC request. On the server, `requireSupabaseAuth` (`src/integrations/supabase/auth-middleware.ts`) validates the JWT via `supabase.auth.getClaims(token)` and injects `{ supabase, userId, claims }` into the handler's context. The handler then calls into `services/<domain>/service.ts` → `repository.ts`.

**Pattern B — Direct client query** (Dashboard, Journaling, Mood Tracking, Habit Tracking, Goal capture): the route component calls `@/integrations/supabase/client` directly from `useQuery`/`useMutation`. There is no server-fn, no service, no repository — the browser's Supabase client (carrying the user's session) talks straight to Postgres, and **Row-Level Security is the only access control**, not any application-layer check.

This distinction is called out per-feature below rather than re-diagrammed every time.

---

## 1. Authentication

### User interaction

Sign up (email + password or "Continue with Google"), sign in, forgot-password → reset, sign out. Also the implicit re-auth check every authenticated page load performs.

### Entry component

`src/routes/auth.tsx` (`AuthPage`), `src/routes/reset-password.tsx`, `src/routes/onboarding.tsx` (post-signup), `src/routes/_authenticated/route.tsx` (`beforeLoad` guard on every authenticated page).

### Hooks involved

`useState` (mode/email/password/preferredName/loading), `useNavigate`, `Route.useSearch` (Zod-validated `mode`/`next` params), `useEffect` (session check on mount → auto-redirect if already signed in).

### Services invoked

None from `services/`. Auth talks directly to Supabase Auth (`supabase.auth.signUp`, `signInWithPassword`, `resetPasswordForEmail`, `getSession`, `getUser`, `onAuthStateChange`) and to `src/integrations/lovable/index.ts` (`lovable.auth.signInWithOAuth("google", …)`, which brokers the OAuth flow via `@lovable.dev/cloud-auth-js` and then calls `supabase.auth.setSession`).

### Repository interactions

None — no custom repository sits in front of Supabase Auth.

### Database operations

Supabase manages `auth.users` directly. A DB trigger, `handle_new_user()` (SQL, `SECURITY DEFINER`), auto-inserts a matching `public.profiles` row on signup, seeded with `preferred_name` from user metadata or the email's local part.

### AI services

None.

### State updates

Local component state only, plus a global side effect: `src/routes/__root.tsx` subscribes to `supabase.auth.onAuthStateChange`; on `SIGNED_IN`/`SIGNED_OUT`/`USER_UPDATED` it calls `router.invalidate()` and (except on sign-out) `queryClient.invalidateQueries()`, so every route's cached data refetches under the new identity.

### Error handling

`try/catch` around each Supabase Auth call → `toast.error(err.message)`. OAuth: `res.error` → `toast.error`. The `_authenticated` layout's `beforeLoad` throws a TanStack Router `redirect()` to `/auth` (no session) or `/onboarding` (`profiles.onboarded === false`) rather than rendering an error.

### Response back to UI

`goNext()` navigates to `next` (if present and same-origin) or `/dashboard`; signup with no `next` routes to `/onboarding` instead.

```mermaid
sequenceDiagram
    participant U as User
    participant Auth as auth.tsx
    participant SB as Supabase Auth
    participant Trig as DB trigger (handle_new_user)
    participant Guard as _authenticated/route.tsx (beforeLoad)

    U->>Auth: Submit email + password (signup)
    Auth->>SB: supabase.auth.signUp({ email, password, data })
    SB->>Trig: INSERT auth.users row
    Trig->>Trig: INSERT public.profiles (id, preferred_name)
    SB-->>Auth: session
    Auth-->>U: navigate to /onboarding

    U->>Guard: Later: request /dashboard
    Guard->>SB: supabase.auth.getUser()
    SB-->>Guard: user
    Guard->>SB: SELECT profiles.onboarded WHERE id = user.id
    SB-->>Guard: { onboarded: true }
    Guard-->>U: render dashboard
```

### Cross-cutting: server-fn auth handshake (used by AI Chat, Weekly Insights)

```mermaid
sequenceDiagram
    participant U as Browser
    participant MW as attachSupabaseAuth (client middleware)
    participant FN as createServerFn handler
    participant AMW as requireSupabaseAuth (server middleware)
    participant SB as Supabase

    U->>MW: useServerFn(...)({ data })
    MW->>SB: supabase.auth.getSession() (local, no network round-trip if cached)
    MW->>FN: fetch with Authorization: Bearer <token>
    FN->>AMW: middleware chain
    AMW->>SB: supabase.auth.getClaims(token)
    SB-->>AMW: claims { sub: userId }
    AMW->>FN: context = { supabase, userId, claims }
    FN-->>U: handler result
```

---

## 2. Dashboard

### User interaction

Land on `/dashboard`; read the daily affirmation and streak; tap one of 10 mood emoji buttons for a one-tap check-in; click a quick-action card (Coach / Exercises / Journal).

### Entry component

`src/routes/_authenticated/dashboard.tsx` (`Dashboard`).

### Hooks involved

`useProfile()` and `useMoodTrend()` — both local wrappers around `useQuery`; `useMutation` (`quickMood`); `useQueryClient`.

### Services invoked

None — Pattern B (direct client query).

### Repository interactions

None.

### Database operations

`SELECT * FROM profiles WHERE id = user.id` (via `.maybeSingle()`); `SELECT mood, created_at FROM mood_entries WHERE created_at >= (now - 13 days)`; `INSERT INTO mood_entries (user_id, mood)` on quick check-in (only the `mood` field — no energy/sleep/stress/emotions/notes, unlike the full Mood Tracking form).

### AI services

None.

### State updates

TanStack Query cache keys `["profile"]` and `["mood-trend"]`; `quickMood`'s `onSuccess` invalidates `["mood-trend"]` (not `["profile"]`, since the mutation doesn't touch `profiles`).

### Error handling

`quickMood.onError` → `toast.error`. The two `useQuery` calls have no explicit error branch — a failed fetch just leaves `data` `undefined`, which the JSX treats as an empty/default state via `?? []` / `?? "friend"` fallbacks.

### Response back to UI

`toast.success("Mood logged 🌱")`; the 14-day line chart (Recharts) re-renders once `["mood-trend"]` refetches.

```mermaid
sequenceDiagram
    participant U as User
    participant Dash as dashboard.tsx
    participant SB as Supabase (client, RLS-scoped)

    Dash->>SB: SELECT profiles WHERE id = user.id
    SB-->>Dash: profile row
    Dash->>SB: SELECT mood_entries WHERE created_at >= now-13d
    SB-->>Dash: rows
    Dash-->>U: render greeting, streak, 14-day trend chart

    U->>Dash: Tap mood emoji (e.g. 8)
    Dash->>SB: INSERT mood_entries (user_id, mood=8)
    SB-->>Dash: ok
    Dash->>Dash: invalidateQueries(["mood-trend"])
    Dash-->>U: toast "Mood logged 🌱", chart updates
```

---

## 3. AI Chat (Coach)

### User interaction

Open `/coach` → list of past conversations + "New session"; open a thread (`/coach/$id`); type a message or tap a suggested prompt and send; optionally clear the conversation.

### Entry component

`src/routes/_authenticated/coach.index.tsx` (list/create), `src/routes/_authenticated/coach.$id.tsx` (thread).

### Hooks involved

`useServerFn` (for `listConversations`, `createConversation`, `listMessages`, `sendCoachMessage`, `clearMessages`), `useQuery`, `useMutation`, `useQueryClient`, `useState`/`useRef`/`useEffect` (input box, autoscroll, input focus, crisis-banner visibility).

### Services invoked

All inside `sendCoachMessage` (`src/features/coach/functions.ts`), Pattern A:

- `retrieveMemoriesForPrompt` (`src/memory/retrieval.ts`) → `memoryService.retrieve` → `memoryRepository.match` (pgvector RPC).
- `profileService.buildSystemBlock` (`src/services/profile/service.ts`) → `profileRepository.get`.
- `detectCrisis` (`src/services/coach/crisis.ts`) — pure keyword match, no I/O.
- `chatText` (`src/ai/gateway.ts`) — generates the assistant reply.
- **Background, non-blocking, only if not a crisis message** (`Promise.all(...).catch(() => undefined)` per call): `memoryService.extractAndStore`, `graphService.extractAndStore`, `profileService.evolve`.

### Repository interactions

`ai_conversations` (insert on new thread, update title/`updated_at` on every turn), `ai_messages` (select history, insert user message, insert assistant message), `memories` (via `match_memories`/`touch_memories_used` RPCs, plus insert on extraction), `user_profile_insights` (select + upsert), `eg_nodes`/`eg_edges` (insert, via `graphRepository.persistExtraction`).

### Database operations

See above — this is the single most write-heavy flow in the app: one user turn can touch `ai_messages` (×2), `ai_conversations` (×1), `memories` (0–5 inserts), `eg_nodes`/`eg_edges` (0–N inserts), and `user_profile_insights` (0–1 upsert).

### AI services

Four separate LLM calls per non-crisis turn, and **they currently target two different providers** (documented as-is, not a design intent): `chatText` and `embed` (via `memory/embeddings.ts`, used inside memory retrieval and storage) go through `src/ai/gateway.ts`, which calls Google Gemini directly. `extractMemoriesFromMessage` (`src/memory/extractor.ts`), `extractGraph` (`src/services/graph/extractor.ts`), and `computeProfileDelta` (`src/services/profile/updater.ts`) each still call Lovable's AI Gateway URL directly with their own `fetch`, unaffected by the Gemini migration applied to `ai/gateway.ts` — see `docs/DEPENDENCY_GRAPH.md` §5 for this coupling issue.

### State updates

Optimistic insert of the user's message into the `["messages", id]` query cache before the mutation resolves; both `["messages", id]` and `["conversations"]` invalidated on success; `crisisShown` local state set if the response flags `crisis: true`.

### Error handling

`send.onError`/`clear.onError` → `toast.error`. Crisis detection is a _safety branch_, not an error path: it swaps in `CRISIS_SYSTEM_NOTE` and skips the background extraction step entirely. All three background extraction calls are wrapped in `.catch(() => undefined)` — failures there are silent and never surface to the user.

### Response back to UI

The saved assistant message row is returned from `sendCoachMessage`; the UI invalidates and refetches `["messages", id]`, rendering the new turn via `react-markdown`; the view auto-scrolls to the bottom.

```mermaid
sequenceDiagram
    participant U as User
    participant UI as coach.$id.tsx
    participant FN as sendCoachMessage (server fn)
    participant Mem as memory/retrieval + service
    participant Prof as profileService
    participant Gemini as ai/gateway.ts (Gemini)
    participant DB as Supabase

    U->>UI: type message, press send
    UI->>UI: optimistic append to ["messages", id]
    UI->>FN: sendFn({ conversationId, content, tone })
    FN->>DB: SELECT last 40 ai_messages
    FN->>DB: INSERT user ai_message
    FN->>DB: UPDATE ai_conversations.updated_at (+title if first msg)
    FN->>FN: detectCrisis(content)
    par retrieval (parallel)
        FN->>Mem: retrieveMemoriesForPrompt(...)
        Mem->>Gemini: embed(query)
        Gemini-->>Mem: vector
        Mem->>DB: rpc match_memories(...)
        DB-->>Mem: top-K memories
    and
        FN->>Prof: buildSystemBlock(...)
        Prof->>DB: SELECT user_profile_insights
    end
    FN->>Gemini: chatText([system, profile, memory, history..., user])
    Gemini-->>FN: assistant reply text
    FN->>DB: INSERT assistant ai_message
    alt not a crisis message
        par background extraction (fire-and-forget)
            FN->>DB: extractMemoriesFromMessage → INSERT memories
        and
            FN->>DB: extractGraph → INSERT eg_nodes/eg_edges
        and
            FN->>DB: computeProfileDelta → UPSERT user_profile_insights
        end
    end
    FN-->>UI: { message, crisis }
    UI->>UI: invalidate ["messages", id], ["conversations"]
    UI-->>U: render assistant reply (markdown)
```

---

## 4. Journaling

### User interaction

Write an optional title + free-text content, click "Save entry"; browse past entries; delete an entry.

### Entry component

`src/routes/_authenticated/journal.tsx`.

### Hooks involved

`useQuery(["journal"])`, `useMutation` (`save`, `del`), `useQueryClient`, `useState` (title/content).

### Services invoked

None — Pattern B.

### Repository interactions

None.

### Database operations

`SELECT * FROM journal_entries ORDER BY created_at DESC`; `INSERT INTO journal_entries (user_id, title, content)`; `DELETE FROM journal_entries WHERE id = ...`.

### AI services

**None.** The `journal_entries` table has `themes text[]` and `detected_mood text` columns that look intended for AI enrichment, but no code path in the current implementation populates them — every insert only ever sets `title`/`content`.

### State updates

`title`/`content` local state cleared on successful save; `["journal"]` query invalidated after both insert and delete.

### Error handling

`save.onError` → `toast.error`; `del` has **no `onError` handler** — a failed delete surfaces no toast, only a stale/unchanged list once the invalidated query refetches (which won't remove the row, since the delete didn't actually succeed).

### Response back to UI

New entry appears at the top of the list after refetch; deleted entry disappears (on success).

```mermaid
sequenceDiagram
    participant U as User
    participant J as journal.tsx
    participant SB as Supabase (client, RLS-scoped)

    U->>J: Write entry, click Save
    J->>SB: INSERT journal_entries (title, content)
    SB-->>J: ok
    J->>J: invalidateQueries(["journal"])
    J->>SB: SELECT journal_entries ORDER BY created_at DESC
    SB-->>J: rows
    J-->>U: new entry rendered at top

    U->>J: Click delete on an entry
    J->>SB: DELETE journal_entries WHERE id = ...
    SB-->>J: ok (or silent failure — no onError)
    J->>J: invalidateQueries(["journal"])
```

---

## 5. Mood Tracking

### User interaction

Drag Mood/Energy/Sleep/Stress sliders (1–10), toggle emotion chips, optionally write notes, click "Log entry"; separately, view the 14-day trend chart, the top-emotions bar chart, and a recent-entries list. (A one-tap variant also exists on the Dashboard — see §2.)

### Entry component

`src/routes/_authenticated/mood.tsx` (full form + charts); `dashboard.tsx` (quick check-in only).

### Hooks involved

`useQuery(["mood-list"])` (29-day window), `useMutation` (`save`), `useQueryClient`, six `useState` calls (mood/energy/sleep/stress/emotions/notes).

### Services invoked

None — Pattern B.

### Repository interactions

None.

### Database operations

`SELECT * FROM mood_entries WHERE created_at >= now-29d ORDER BY created_at DESC`; `INSERT INTO mood_entries (user_id, mood, energy, sleep, stress, emotions, notes)`.

### AI services

None directly in this flow — but `mood_entries` is the raw input to the prediction RPCs (`predict_bad_days_by_dow`, `predict_seasonal_mood`, `predict_sleep_mood_correlation`) and to Weekly Insights' LLM summary (see §9).

### State updates

Six local form fields; `notes`/`emotions` reset after a successful save; `["mood-list"]` and (from the dashboard variant) `["mood-trend"]` invalidated.

### Error handling

`save.onError` → `toast.error`.

### Response back to UI

Trend line chart and emotion bar chart (both Recharts, computed client-side by aggregating the refetched `entries` array) update; the new entry appears in the "Recent entries" list.

```mermaid
sequenceDiagram
    participant U as User
    participant M as mood.tsx
    participant SB as Supabase (client, RLS-scoped)

    M->>SB: SELECT mood_entries WHERE created_at >= now-29d
    SB-->>M: rows
    M->>M: client-side aggregate into 14-day trend + emotion counts
    M-->>U: render sliders, charts, recent list

    U->>M: adjust sliders, pick emotions, click Log entry
    M->>SB: INSERT mood_entries (mood, energy, sleep, stress, emotions, notes)
    SB-->>M: ok
    M->>M: invalidateQueries(["mood-list"], ["mood-trend"])
    M-->>U: toast "Logged", charts + list update
```

---

## 6. Habit Tracking

### User interaction

Type a habit name or tap a suggested chip to create a habit; click a day cell in the 7-day grid to toggle whether it was done that day; click the trash icon to archive a habit.

### Entry component

`src/routes/_authenticated/habits.tsx`.

### Hooks involved

`useQuery(["habits"])`, `useQuery(["habit-logs"])` (7-day window), `useMutation` (`createHabit`, `toggleLog`, `archive`), `useQueryClient`, `useState` (name).

### Services invoked

None — Pattern B.

### Repository interactions

None.

### Database operations

`SELECT * FROM habits WHERE archived = false ORDER BY created_at`; `SELECT habit_id, logged_on FROM habit_logs WHERE logged_on >= (today - 6d)`; `INSERT INTO habits (user_id, name)`; toggle is read-then-branch: if a log row for that `(habit_id, logged_on)` already exists client-side, `DELETE` it, else `INSERT` it (the table also enforces `UNIQUE(habit_id, logged_on)` server-side); `UPDATE habits SET archived = true WHERE id = ...`.

### AI services

None.

### State updates

`["habits"]` invalidated on create/archive; `["habit-logs"]` invalidated on toggle; `name` field cleared after create.

### Error handling

`createHabit.onError` → `toast.error`. `toggleLog` and `archive` have **no `onError` handler** — failures are silent beyond the query cache staying unchanged.

### Response back to UI

New habit row appears; grid cell fills/empties immediately after refetch; archived habits disappear from the list (the row still exists in the DB with `archived = true`, filtered out by the `SELECT`).

```mermaid
sequenceDiagram
    participant U as User
    participant H as habits.tsx
    participant SB as Supabase (client, RLS-scoped)

    U->>H: Type "Meditate", click Add
    H->>SB: INSERT habits (name="Meditate")
    SB-->>H: ok
    H->>H: invalidateQueries(["habits"])

    U->>H: Tap today's cell for a habit
    H->>H: check local logs cache for existing (habit_id, today)
    alt already logged
        H->>SB: DELETE habit_logs WHERE habit_id=... AND logged_on=today
    else not yet logged
        H->>SB: INSERT habit_logs (habit_id, logged_on=today)
    end
    SB-->>H: ok
    H->>H: invalidateQueries(["habit-logs"])
    H-->>U: cell toggles filled/empty
```

---

## 7. Goal Tracking

**As implemented, this is a single write-once preference, not an ongoing tracking feature** — documented as-is.

### User interaction

During onboarding only: select any number of goal chips from a fixed list of 10 (e.g. "Reduce anxiety", "Better sleep").

### Entry component

`src/routes/onboarding.tsx`.

### Hooks involved

`useState<string[]>(goals)`, a `toggleGoal` handler; no `useQuery` for goals anywhere in the app.

### Services invoked

None — Pattern B.

### Repository interactions

None.

### Database operations

A single `UPDATE profiles SET goals = [...], age = ..., experience = ..., ai_tone = ..., reminder_time = ..., onboarded = true WHERE id = user.id`, executed once at the end of onboarding (`finish()`). Goals are stored as `text[]` on the `profiles` row.

### AI services

None.

### State updates

Local `goals` array during the onboarding wizard only. **No TanStack Query cache key exists for goals** — they are never read back by any other screen.

### Error handling

`toast.error(error.message)` if the final `UPDATE` fails.

### Response back to UI

On success: `toast.success("Welcome to Solace 🌱")`, then `navigate({ to: "/dashboard" })`.

### What does not exist

There is no goal-editing UI (`settings.tsx` does not expose `goals`), no per-goal progress tracking, no completion/milestone mechanism, and no dashboard widget referencing `profiles.goals`. The column is set once at onboarding and, in the current implementation, never read again anywhere in `src/`.

```mermaid
sequenceDiagram
    participant U as User
    participant O as onboarding.tsx
    participant SB as Supabase (client, RLS-scoped)

    U->>O: Select goal chips (local state only)
    U->>O: Complete wizard, click Finish
    O->>SB: UPDATE profiles SET goals=[...], onboarded=true, ...
    SB-->>O: ok
    O-->>U: toast + navigate to /dashboard
    Note over O,SB: profiles.goals is never read again by any other route
```

---

## 8. Recommendations

**Fully implemented on the backend; no UI route calls it.** Documented as the backend flow that exists, with the gap stated explicitly.

### User interaction

None currently — there is no page under `src/routes/` that invokes any of `logIntervention`, `updateIntervention`, `deleteIntervention`, `listInterventions`, or `getInterventionAnalytics` (confirmed: no route imports `@/features/interventions/functions`).

### Entry component

None (no UI entry point in the current implementation).

### Hooks involved

None — this flow is only reachable by directly calling the server functions in `src/features/interventions/functions.ts` (e.g. from a script, or a future UI not yet built).

### Services invoked

`interventionService` (`src/services/interventions/service.ts`): `log()` computes a heuristic `effectiveness_score` in TypeScript from mood/stress/energy deltas (`5 + moodΔ·0.6 − stressΔ·0.6 + energyΔ·0.3`, clamped 0–10) when one isn't supplied; `analytics()` ranks interventions and derives `topRecommendations` (top 5 by `rank_score`).

### Repository interactions

`interventionRepository` (`src/services/interventions/repository.ts`) — CRUD against `intervention_logs`, plus two analytics RPC calls.

### Database operations

`INSERT`/`UPDATE`/`DELETE`/`SELECT` on `intervention_logs`; RPC `intervention_effectiveness` (ranked-by-effectiveness aggregate) and `intervention_effectiveness_by_trigger` (effectiveness conditioned on a trigger label).

### AI services

None directly — the effectiveness score is a deterministic formula, not an LLM call. (Its inputs — mood/stress/energy before/after — are the kind of data the AI Chat flow's crisis/CBT exchanges could plausibly generate, but `sendCoachMessage` never calls `interventionService`, so there is no current write path into `intervention_logs` from anywhere in the app either — the table exists and is fully wired for CRUD + analytics, but nothing populates or reads it today.)

### State updates / Error handling / Response back to UI

N/A — no consuming component exists to hold state, handle errors, or render a response.

```mermaid
sequenceDiagram
    participant Caller as (no current UI caller)
    participant FN as features/interventions/functions.ts
    participant Svc as interventionService
    participant Repo as interventionRepository
    participant DB as Supabase

    Note over Caller,FN: No route in src/routes/ currently invokes this path
    Caller->>FN: logIntervention({ ...fields })
    FN->>Svc: log(supabase, userId, input)
    Svc->>Svc: computeEffectiveness(input)
    Svc->>Repo: create(supabase, userId, row)
    Repo->>DB: INSERT intervention_logs
    DB-->>Repo: row
    Repo-->>Svc: row
    Svc-->>FN: row
    FN-->>Caller: row

    Caller->>FN: getInterventionAnalytics()
    FN->>Svc: analytics(supabase, userId)
    Svc->>Repo: ranking(...) + rankingByTrigger(...)
    Repo->>DB: rpc intervention_effectiveness / intervention_effectiveness_by_trigger
    DB-->>Repo: ranked rows
    Repo-->>Svc: rows
    Svc-->>FN: { ranking, byTrigger, topRecommendations }
    FN-->>Caller: analytics payload
```

---

## 9. Analytics

Two distinct things exist under this heading with very different reachability, documented separately.

### 9a. Weekly Insights — the only analytics reachable from the UI

**User interaction**: navigate to `/insights`; click "Regenerate".

**Entry component**: `src/routes/_authenticated/insights.tsx`.

**Hooks involved**: `useServerFn(getWeeklyInsights)`, `useQuery(["weekly-insights"], { staleTime: 30 min })`, `refetch`/`isFetching`.

**Services invoked**: None from `services/<domain>` — unusually for this codebase, `src/features/insights/functions.ts` contains its data-aggregation logic inline rather than delegating to a service, and queries Supabase directly rather than through a repository (Pattern A for auth, but without the usual service/repository split underneath).

**Repository interactions**: None (direct `context.supabase.from(...)` calls inside the feature fn itself).

**Database operations**: four parallel `SELECT`s, each filtered to the last 7 days: `mood_entries` (mood/stress/energy/emotions/notes), `journal_entries` (title/content), `thought_records` (situation/automatic_thought/alternative_thought), `exercise_progress` (slug/completed_at).

**AI services**: `chatText` (`src/ai/gateway.ts` → Gemini) generates `{wins, reflect, focus, goal}` as JSON from the aggregated week. If total activity across all four tables is below 3 entries, the handler short-circuits with `hasEnoughData: false` and **never calls the LLM at all**.

**State updates**: `["weekly-insights"]` query cache, 30-minute `staleTime` — revisiting the page within that window shows the cached result without recomputing; "Regenerate" forces a refetch.

**Error handling**: no `try/catch` inside the handler beyond what `chatText`/`friendlyError` (`AiGatewayError`) provide; a thrown error propagates to `useQuery`'s `isError`/`error`, rendered directly as a red-text block in the UI.

**Response back to UI**: stat tiles (mood count/avg, journal count, exercises done), top-emotions chips, "Wins"/"Areas for reflection" sections, and Focus/Goal cards render from the returned JSON.

```mermaid
sequenceDiagram
    participant U as User
    participant I as insights.tsx
    participant FN as getWeeklyInsights (server fn)
    participant DB as Supabase
    participant Gemini as ai/gateway.ts (Gemini)

    U->>I: Navigate to /insights
    I->>FN: fn() via useServerFn
    par 4 parallel reads
        FN->>DB: SELECT mood_entries (last 7d)
    and
        FN->>DB: SELECT journal_entries (last 7d)
    and
        FN->>DB: SELECT thought_records (last 7d)
    and
        FN->>DB: SELECT exercise_progress (last 7d)
    end
    FN->>FN: compute stats + topEmotions
    alt total activity < 3
        FN-->>I: { hasEnoughData: false, stats, message }
    else enough data
        FN->>Gemini: chatText([system, "here is my data: {...}"])
        Gemini-->>FN: JSON { wins, reflect, focus, goal }
        FN-->>I: { hasEnoughData: true, stats, wins, reflect, focus, goal }
    end
    I-->>U: render stat tiles, wins/reflect, focus/goal cards
```

### 9b. Prediction & Graph analytics — backend-complete, not consumed by any route

**User interaction**: none currently — no route imports `@/features/prediction/functions` or `@/features/graph/functions` (confirmed by grep).

**Services invoked**: `predictionService.compute`/`computeAndPersist` (`src/services/prediction/service.ts`) runs 5 RPCs in parallel and derives a confidence score per pattern (`1 − e^(−samples/k)`, per-pattern `k`); `graphService.analytics` (`src/services/graph/service.ts`) aggregates top nodes per type plus average recovery time.

**Repository/DB**: `predictionRepository` → RPCs `predict_bad_days_by_dow`, `predict_recurring_stressors`, `predict_seasonal_mood`, `predict_sleep_mood_correlation`, `predict_work_stress`, plus the `prediction_snapshots` table (`computeAndPersist` writes one snapshot row per pattern). `graphRepository` → RPCs `eg_top_nodes` (×4 node types) and `eg_avg_recovery`, reading from `eg_nodes`/`eg_edges`.

**AI services**: none directly in this path (pure SQL aggregation) — but the `eg_nodes`/`eg_edges` data these RPCs read is itself populated by the AI Chat flow's background graph extraction (§3), so this analytics layer's _inputs_ are AI-derived even though its own computation isn't.

**State/Error/Response**: N/A — with no consuming route, there is no client-side state, error handling, or rendered response for this path today; `computePredictions`, `listPredictionSnapshots`, `deletePredictionSnapshot`, `listGraphNodes`, `listGraphEdges`, and `getGraphAnalytics` are all fully implemented and callable, just unused by any current page.

```mermaid
sequenceDiagram
    participant Caller as (no current UI caller)
    participant FN as features/prediction/functions.ts
    participant Svc as predictionService
    participant Repo as predictionRepository
    participant DB as Supabase

    Note over Caller,FN: No route in src/routes/ currently invokes this path
    Caller->>FN: computePredictions({ windowDays, persist: true })
    FN->>Svc: computeAndPersist(supabase, userId, opts)
    par 5 parallel RPCs
        Svc->>Repo: badDaysByDow(...)
    and
        Svc->>Repo: recurringStressors(...)
    and
        Svc->>Repo: seasonalMood(...)
    and
        Svc->>Repo: sleepCorrelation(...)
    and
        Svc->>Repo: workStress(...)
    end
    Repo->>DB: rpc predict_*(...)
    DB-->>Repo: rows
    Repo-->>Svc: rows
    Svc->>Svc: derive confidence per pattern
    Svc->>Repo: saveSnapshot(...) x5
    Repo->>DB: INSERT prediction_snapshots
    Svc-->>FN: PredictionBundle
    FN-->>Caller: bundle
```

---

## Summary table

| Feature                         | Access pattern                                                             | UI reachable today?                     | AI involved?                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Authentication                  | Direct Supabase Auth (Pattern B) + server-fn handshake for every other RPC | Yes                                     | No                                                                                                   |
| Dashboard                       | Pattern B                                                                  | Yes                                     | No                                                                                                   |
| AI Chat (Coach)                 | Pattern A                                                                  | Yes                                     | Yes — chat + embeddings via `ai/gateway.ts` (Gemini); 3 extractors still call Lovable's URL directly |
| Journaling                      | Pattern B                                                                  | Yes                                     | No (schema has unused AI-enrichment columns)                                                         |
| Mood Tracking                   | Pattern B                                                                  | Yes                                     | No directly (feeds Weekly Insights + unconsumed predictions)                                         |
| Habit Tracking                  | Pattern B                                                                  | Yes                                     | No                                                                                                   |
| Goal Tracking                   | Pattern B, write-once                                                      | Partial — capture only, never read back | No                                                                                                   |
| Recommendations (interventions) | Pattern A, fully built                                                     | **No — no route consumes it**           | No (deterministic score)                                                                             |
| Analytics — Weekly Insights     | Pattern A                                                                  | Yes                                     | Yes — `chatText` via `ai/gateway.ts`                                                                 |
| Analytics — Predictions/Graph   | Pattern A, fully built                                                     | **No — no route consumes it**           | Indirectly (graph data is AI-extracted; prediction math is pure SQL)                                 |
