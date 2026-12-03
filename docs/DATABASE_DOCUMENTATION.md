# Solace — Database Documentation

> **Status (2026-12-01): reference snapshot, not live truth.** Written Aug-Sep 2026 and verified against code at that time, before most of the Lovable removal. Where this disagrees with the code, the code wins. Known stale areas: Lovable OAuth / MCP / error-reporting descriptions (removed or scheduled for removal), the Supabase project ref (now `tplejimvmqwiotvdvzvj`), and any claim that generated Supabase types are current (46 `as never` casts exist). Refresh a section only when a task changes that subsystem; see `docs/ARCHITECTURE.md` for the maintained current-state summary.

This document describes the **current, as-built** database implementation, verified directly against `supabase/migrations/*.sql` (the actual DDL) and `src/integrations/supabase/types.ts` (the generated client types), not against any external design document. **No `DATABASE_SCHEMA.md` exists anywhere in this repository** — it was searched for and not found, so there is nothing to reconcile against; everything below is derived solely from the migration files and cross-checked against the generated types and the application code that queries the database. Where something could not be verified from the repository (e.g. dashboard-only Supabase project settings), it is marked **UNKNOWN** rather than assumed.

No files were modified to produce this document.

---

## 1. Database Technology and Configuration

- **Engine**: PostgreSQL, hosted on **Supabase Cloud** (not self-hosted, not a local Supabase CLI stack — `supabase/config.toml` contains only `project_id = "tplejimvmqwiotvdvzvj"`, no local `[db]`/`[auth]`/`[api]` blocks, no `supabase/seed.sql`).
- **Extensions enabled**: `vector` (pgvector), enabled via `CREATE EXTENSION IF NOT EXISTS vector;` in migration `20260716193926_...sql`, required for the `memories.embedding` column and its HNSW index.
- **Migration tooling**: standard Supabase CLI migration files under `supabase/migrations/`, named `<timestamp>_<uuid>.sql`. 7 migration files exist (see §20).
- **Client library**: `@supabase/supabase-js` v2 (per `package.json`), instantiated in three places (browser client, server client, MCP-tool client — see §21).
- **Generated types**: `src/integrations/supabase/types.ts` (977 lines) — **was verified up to date when this was written (Aug 2026); the Oct 2026 audit found 46 `as never` casts attributed to stale types, so regenerate them (DEVELOPMENT_PLAN Phase 0)**: every one of the 15 tables and all 11 RPC-callable functions present in the migrations are correctly and completely typed here, including foreign-key relationships, enum types, and function argument/return shapes (verified column-by-column against the migration DDL — see §22 for why this matters against a common assumption in earlier codebase notes).
- **Connection credentials**: `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` (server + client, `.env`), consumed by `src/integrations/supabase/{client.ts, client.server.ts, auth-middleware.ts}`. No service-role key is present in the committed `.env`; `service_role` grants exist in the schema (see §17) but nothing in the current application code authenticates as `service_role` — every table grant to `service_role` is present in the DDL but **unused by the app** as far as this repository shows (UNKNOWN whether Supabase Cloud dashboard tooling or an external process uses it).

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "id = id"
    AUTH_USERS ||--o{ MOOD_ENTRIES : "id = user_id"
    AUTH_USERS ||--o{ JOURNAL_ENTRIES : "id = user_id"
    AUTH_USERS ||--o{ THOUGHT_RECORDS : "id = user_id"
    AUTH_USERS ||--o{ HABITS : "id = user_id"
    AUTH_USERS ||--o{ HABIT_LOGS : "id = user_id"
    AUTH_USERS ||--o{ EXERCISE_PROGRESS : "id = user_id"
    AUTH_USERS ||--o{ AI_CONVERSATIONS : "id = user_id"
    AUTH_USERS ||--o{ AI_MESSAGES : "id = user_id"
    AUTH_USERS ||--o{ MEMORIES : "id = user_id"
    AUTH_USERS ||--o{ EG_NODES : "id = user_id"
    AUTH_USERS ||--o{ EG_EDGES : "id = user_id"
    AUTH_USERS ||--o| USER_PROFILE_INSIGHTS : "id = user_id"
    AUTH_USERS ||--o{ INTERVENTION_LOGS : "id = user_id"
    AUTH_USERS ||--o{ PREDICTION_SNAPSHOTS : "id = user_id"

    HABITS ||--o{ HABIT_LOGS : "id = habit_id"
    AI_CONVERSATIONS ||--o{ AI_MESSAGES : "id = conversation_id"
    EG_NODES ||--o{ EG_EDGES : "id = source_id"
    EG_NODES ||--o{ EG_EDGES : "id = target_id"

    AUTH_USERS {
        uuid id PK
    }
    PROFILES {
        uuid id PK_FK
        text preferred_name
        int age
        text_array goals
        text experience
        text reminder_time
        text ai_tone
        bool onboarded
        int streak
        date last_check_in
    }
    MOOD_ENTRIES {
        uuid id PK
        uuid user_id FK
        int mood
        int energy
        int sleep
        int stress
        text_array emotions
        text notes
    }
    JOURNAL_ENTRIES {
        uuid id PK
        uuid user_id FK
        text title
        text content
        text_array themes
        text detected_mood
    }
    THOUGHT_RECORDS {
        uuid id PK
        uuid user_id FK
        text situation
        text automatic_thought
        text emotion
        int emotion_intensity
    }
    HABITS {
        uuid id PK
        uuid user_id FK
        text name
        text icon
        int target_per_week
        bool archived
    }
    HABIT_LOGS {
        uuid id PK
        uuid user_id FK
        uuid habit_id FK
        date logged_on
    }
    EXERCISE_PROGRESS {
        uuid id PK
        uuid user_id FK
        text exercise_slug
        timestamptz completed_at
        text reflection
    }
    AI_CONVERSATIONS {
        uuid id PK
        uuid user_id FK
        text title
    }
    AI_MESSAGES {
        uuid id PK
        uuid conversation_id FK
        uuid user_id FK
        text role
        text content
    }
    MEMORIES {
        uuid id PK
        uuid user_id FK
        enum category
        text content
        smallint importance
        vector_3072 embedding
        bool archived
    }
    EG_NODES {
        uuid id PK
        uuid user_id FK
        enum type
        text label
        text normalized_label
        smallint intensity
        smallint valence
    }
    EG_EDGES {
        uuid id PK
        uuid user_id FK
        uuid source_id FK
        uuid target_id FK
        enum relation
        real weight
        int recovery_minutes
    }
    USER_PROFILE_INSIGHTS {
        uuid user_id PK_FK
        jsonb personality
        jsonb communication_style
        text summary
        int version
    }
    INTERVENTION_LOGS {
        uuid id PK
        uuid user_id FK
        text intervention_label
        text normalized_label
        smallint mood_before
        smallint mood_after
        smallint effectiveness_score
    }
    PREDICTION_SNAPSHOTS {
        uuid id PK
        uuid user_id FK
        text pattern_type
        jsonb payload
        numeric confidence
    }
```

---

## 3. All Tables (Summary)

15 tables exist in `public`, defined across 7 migration files, all with RLS enabled and an identical ownership policy shape:

| Table                   | Migration        | Purpose                                      |
| ----------------------- | ---------------- | -------------------------------------------- |
| `profiles`              | `20260714213314` | One row per user; onboarding/preference data |
| `mood_entries`          | `20260714213314` | Mood check-ins                               |
| `journal_entries`       | `20260714213314` | Free-text journal entries                    |
| `thought_records`       | `20260714213314` | CBT thought-record worksheets                |
| `habits`                | `20260714213314` | User-defined habits                          |
| `habit_logs`            | `20260714213314` | Per-day habit completion                     |
| `exercise_progress`     | `20260714213314` | Completed CBT/breathing exercises            |
| `ai_conversations`      | `20260714213314` | Coach chat threads                           |
| `ai_messages`           | `20260714213314` | Coach chat messages                          |
| `memories`              | `20260716193926` | Long-term semantic memory (pgvector)         |
| `eg_nodes`              | `20260717140233` | Emotional-knowledge-graph nodes              |
| `eg_edges`              | `20260717140233` | Emotional-knowledge-graph edges              |
| `user_profile_insights` | `20260717141433` | Evolving psychographic profile               |
| `intervention_logs`     | `20260718081240` | Coping-intervention effectiveness logs       |
| `prediction_snapshots`  | `20260718081723` | Cached prediction-pattern results            |

---

## 4. Per-Table Documentation

### `profiles`

**Purpose**: One row per user, holding onboarding answers and app preferences. `id` **is** the user id (not a separate surrogate key) — this table is a 1:1 extension of `auth.users`.

**Columns**:

| Column           | Type          | Nullable | Default    | Notes                                                                                                                        |
| ---------------- | ------------- | -------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `id`             | `uuid`        | NOT NULL | —          | PK; FK → `auth.users(id)` ON DELETE CASCADE                                                                                  |
| `preferred_name` | `text`        | NULL     | —          |                                                                                                                              |
| `age`            | `int`         | NULL     | —          |                                                                                                                              |
| `goals`          | `text[]`      | NULL     | `'{}'`     |                                                                                                                              |
| `experience`     | `text`        | NULL     | —          |                                                                                                                              |
| `reminder_time`  | `text`        | NULL     | —          | free-text, not a `time` type                                                                                                 |
| `ai_tone`        | `text`        | NULL     | `'gentle'` | no CHECK/enum constraint despite the UI offering exactly 4 fixed values                                                      |
| `onboarded`      | `boolean`     | NOT NULL | `false`    |                                                                                                                              |
| `streak`         | `int`         | NOT NULL | `0`        | column exists but is never written to by any application code (verified: no `UPDATE profiles SET streak` anywhere in `src/`) |
| `last_check_in`  | `date`        | NULL     | —          | same as `streak` — never written to                                                                                          |
| `created_at`     | `timestamptz` | NOT NULL | `now()`    |                                                                                                                              |
| `updated_at`     | `timestamptz` | NOT NULL | `now()`    | maintained by `profiles_updated` trigger                                                                                     |

**Relationships**: `id` → `auth.users.id` (1:1, cascade delete). No other table has a direct FK to `profiles`.

**Indexes**: none beyond the implicit PK index.

**Constraints**: PK on `id`; FK to `auth.users`.

**RLS**: `profiles_own` — `FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id)`.

**Triggers**: `on_auth_user_created` (on `auth.users`, `AFTER INSERT`) calls `handle_new_user()`, which inserts the matching `profiles` row; `profiles_updated` (`BEFORE UPDATE`) calls `set_updated_at()`.

**Used by (features)**: Authentication (row auto-created on signup), Onboarding, Dashboard (read), Settings (read/update), AI Chat (`ai_tone` read inline in `coach.$id.tsx`), the `_authenticated` route guard (`onboarded` check).

**Repository/service files**: **none** — accessed exclusively via direct `supabase.from("profiles")` calls in `src/routes/_authenticated/{dashboard,settings,route}.tsx`, `src/routes/onboarding.tsx`, `src/routes/_authenticated/coach.$id.tsx`. No `profileRepository`-style file exists for this table (not to be confused with `src/services/profile/repository.ts`, which is for the _separate_ `user_profile_insights` table).

---

### `mood_entries`

**Purpose**: Individual mood check-ins (1 row per check-in, not per day).

**Columns**:

| Column       | Type          | Nullable | Default                          |
| ------------ | ------------- | -------- | -------------------------------- |
| `id`         | `uuid`        | NOT NULL | `gen_random_uuid()` (PK)         |
| `user_id`    | `uuid`        | NOT NULL | — (FK → `auth.users.id` CASCADE) |
| `mood`       | `int`         | NOT NULL | —                                |
| `energy`     | `int`         | NULL     | —                                |
| `sleep`      | `int`         | NULL     | —                                |
| `stress`     | `int`         | NULL     | —                                |
| `emotions`   | `text[]`      | NULL     | `'{}'`                           |
| `notes`      | `text`        | NULL     | —                                |
| `created_at` | `timestamptz` | NOT NULL | `now()`                          |

**Relationships**: `user_id` → `auth.users.id`. No `updated_at` column — entries are treated as immutable/append-only in the schema (though the app never actually issues an `UPDATE` against this table either).

**Indexes**: `idx_mood_user_created (user_id, created_at DESC)`.

**Constraints**: none beyond NOT NULL on `mood`/`user_id`/`created_at` — no CHECK constraint enforcing the 1–10 range the UI assumes.

**RLS**: `mood_own` — `FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)`.

**Used by**: Mood Tracking (`/mood`), Dashboard quick check-in, Weekly Insights, prediction RPCs (`predict_bad_days_by_dow`, `predict_seasonal_mood`, `predict_sleep_mood_correlation`).

**Repository/service files**: none — direct client access from `src/routes/_authenticated/{mood,dashboard}.tsx`; read (not written) via SQL inside the `predict_*` RPC bodies and inline in `src/features/insights/functions.ts`.

---

### `journal_entries`

**Purpose**: Free-text journal entries.

**Columns**:

| Column          | Type          | Nullable | Default                  |
| --------------- | ------------- | -------- | ------------------------ |
| `id`            | `uuid`        | NOT NULL | `gen_random_uuid()` (PK) |
| `user_id`       | `uuid`        | NOT NULL | — (FK CASCADE)           |
| `title`         | `text`        | NULL     | —                        |
| `content`       | `text`        | NOT NULL | —                        |
| `themes`        | `text[]`      | NULL     | `'{}'`                   |
| `detected_mood` | `text`        | NULL     | —                        |
| `created_at`    | `timestamptz` | NOT NULL | `now()`                  |
| `updated_at`    | `timestamptz` | NOT NULL | `now()`                  |

**Relationships**: `user_id` → `auth.users.id`.

**Indexes**: none beyond the implicit PK index.

**Constraints**: NOT NULL on `content`.

**RLS**: `journal_own`.

**Triggers**: `journal_updated` (`BEFORE UPDATE`) → `set_updated_at()`.

**Used by**: Journaling (`/journal`), Weekly Insights, `predict_work_stress` RPC (regex keyword match against `content` and `themes`).

**Repository/service files**: none — direct client access from `src/routes/_authenticated/journal.tsx`. **`themes` and `detected_mood` are never populated by any code path** — the columns exist in the schema (suggesting an intended AI-enrichment feature) but every `INSERT` from `journal.tsx` only sets `title`/`content`; no AI call touches this table at all (confirmed in `docs/AI_FLOW.md` §1).

---

### `thought_records`

**Purpose**: CBT thought-record worksheets (situation → automatic thought → evidence → reframe).

**Columns**:

| Column                | Type          | Nullable | Default                  |
| --------------------- | ------------- | -------- | ------------------------ |
| `id`                  | `uuid`        | NOT NULL | `gen_random_uuid()` (PK) |
| `user_id`             | `uuid`        | NOT NULL | — (FK CASCADE)           |
| `situation`           | `text`        | NOT NULL | —                        |
| `automatic_thought`   | `text`        | NOT NULL | —                        |
| `emotion`             | `text`        | NULL     | —                        |
| `emotion_intensity`   | `int`         | NULL     | —                        |
| `evidence_for`        | `text`        | NULL     | —                        |
| `evidence_against`    | `text`        | NULL     | —                        |
| `alternative_thought` | `text`        | NULL     | —                        |
| `new_emotion`         | `text`        | NULL     | —                        |
| `new_intensity`       | `int`         | NULL     | —                        |
| `created_at`          | `timestamptz` | NOT NULL | `now()`                  |
| `updated_at`          | `timestamptz` | NOT NULL | `now()`                  |

**Relationships**: `user_id` → `auth.users.id`.

**Indexes**: none beyond implicit PK.

**Constraints**: NOT NULL on `situation`/`automatic_thought`; no range CHECK on `emotion_intensity`/`new_intensity` despite the UI constraining input to 0–100.

**RLS**: `thoughts_own`.

**Triggers**: `thoughts_updated` → `set_updated_at()`.

**Used by**: the Thought Records page (`/thought-records`) only — full CRUD (select/insert/update/delete), including an edit-in-place flow. Weekly Insights also reads a truncated slice of recent records.

**Repository/service files**: none — direct client access from `src/routes/_authenticated/thought-records.tsx`.

---

### `habits`

**Purpose**: User-defined habit definitions.

**Columns**:

| Column            | Type          | Nullable | Default                  |
| ----------------- | ------------- | -------- | ------------------------ |
| `id`              | `uuid`        | NOT NULL | `gen_random_uuid()` (PK) |
| `user_id`         | `uuid`        | NOT NULL | — (FK CASCADE)           |
| `name`            | `text`        | NOT NULL | —                        |
| `icon`            | `text`        | NULL     | —                        |
| `target_per_week` | `int`         | NULL     | `7`                      |
| `archived`        | `boolean`     | NOT NULL | `false`                  |
| `created_at`      | `timestamptz` | NOT NULL | `now()`                  |

**Relationships**: `user_id` → `auth.users.id`; referenced by `habit_logs.habit_id`.

**Indexes**: none beyond implicit PK.

**Constraints**: NOT NULL on `name`.

**RLS**: `habits_own`.

**Used by**: Habit Tracking (`/habits`) — create + archive (soft-delete via `archived`, row is never hard-deleted). `icon` and `target_per_week` are set at insert-time defaults only — the UI never lets the user set an icon or a custom weekly target; every habit created from the app uses the column defaults (`target_per_week = 7`, `icon = NULL`).

**Repository/service files**: none — direct client access from `src/routes/_authenticated/habits.tsx`.

---

### `habit_logs`

**Purpose**: One row per (habit, day) marking that habit as done.

**Columns**:

| Column       | Type          | Nullable | Default                        |
| ------------ | ------------- | -------- | ------------------------------ |
| `id`         | `uuid`        | NOT NULL | `gen_random_uuid()` (PK)       |
| `user_id`    | `uuid`        | NOT NULL | — (FK CASCADE to `auth.users`) |
| `habit_id`   | `uuid`        | NOT NULL | — (FK CASCADE to `habits.id`)  |
| `logged_on`  | `date`        | NOT NULL | `CURRENT_DATE`                 |
| `created_at` | `timestamptz` | NOT NULL | `now()`                        |

**Relationships**: `user_id` → `auth.users.id`; `habit_id` → `habits.id` (cascade delete — deleting a habit row would delete its logs, though the app never hard-deletes habits, only archives them).

**Indexes**: none beyond the implicit PK and the unique constraint's backing index.

**Constraints**: `UNIQUE (habit_id, logged_on)` — enforces at most one log per habit per day; the app's toggle logic (delete-if-exists-else-insert) relies on this being enforceable, though it pre-checks client-side rather than relying on the constraint to reject a duplicate.

**RLS**: `habit_logs_own`.

**Used by**: Habit Tracking's 7-day grid (toggle on/off per day).

**Repository/service files**: none — direct client access from `src/routes/_authenticated/habits.tsx`.

---

### `exercise_progress`

**Purpose**: A log row per completed exercise (breathing exercises, cognitive restructuring, etc. — the catalog itself lives in code, `src/lib/exercises.ts`, not the database).

**Columns**:

| Column          | Type          | Nullable | Default                  |
| --------------- | ------------- | -------- | ------------------------ |
| `id`            | `uuid`        | NOT NULL | `gen_random_uuid()` (PK) |
| `user_id`       | `uuid`        | NOT NULL | — (FK CASCADE)           |
| `exercise_slug` | `text`        | NOT NULL | —                        |
| `completed_at`  | `timestamptz` | NOT NULL | `now()`                  |
| `reflection`    | `text`        | NULL     | —                        |

**Relationships**: `user_id` → `auth.users.id`. `exercise_slug` is a free-text string matched against the static catalog in `src/lib/exercises.ts` at the application layer — **there is no FK or CHECK constraint tying it to a fixed set of valid slugs**.

**Indexes**: none beyond implicit PK.

**Constraints**: NOT NULL on `exercise_slug`.

**RLS**: `exercise_own`.

**Used by**: the Exercises page (`/exercises`) — inserts a row when a user clicks "Mark complete." **`reflection` is never set by any code path** — the column exists but no UI collects a reflection, so it is always `NULL` in current usage. Weekly Insights also reads a count of this table's rows for the week.

**Repository/service files**: none — direct client access from `src/routes/_authenticated/exercises.tsx`.

---

### `ai_conversations`

**Purpose**: A coach chat thread.

**Columns**:

| Column       | Type          | Nullable | Default                  |
| ------------ | ------------- | -------- | ------------------------ |
| `id`         | `uuid`        | NOT NULL | `gen_random_uuid()` (PK) |
| `user_id`    | `uuid`        | NOT NULL | — (FK CASCADE)           |
| `title`      | `text`        | NOT NULL | `'New session'`          |
| `created_at` | `timestamptz` | NOT NULL | `now()`                  |
| `updated_at` | `timestamptz` | NOT NULL | `now()`                  |

**Relationships**: `user_id` → `auth.users.id`; referenced by `ai_messages.conversation_id`.

**Indexes**: none beyond implicit PK.

**Constraints**: none beyond NOT NULL defaults.

**RLS**: `convo_own`.

**Triggers**: `convo_updated` → `set_updated_at()` (also updated manually inside `sendCoachMessage` on every new message, in addition to whatever the trigger does on a raw `UPDATE`).

**Used by**: AI Chat — thread list (`/coach`), thread view (`/coach/$id`), title auto-set from the first message, `updated_at` bump on every turn for sort order.

**Repository/service files**: none — a dedicated `services/coach/` repository does not exist for this table; all access is inline `context.supabase.from("ai_conversations")` calls inside `src/features/coach/functions.ts` (the one exception in the codebase where a `features/*/functions.ts` file talks to the database directly rather than through a `service.ts`/`repository.ts` pair — see `docs/DEPENDENCY_GRAPH.md` for the broader pattern).

---

### `ai_messages`

**Purpose**: Individual chat turns within an `ai_conversations` thread.

**Columns**:

| Column            | Type          | Nullable | Default                                 |
| ----------------- | ------------- | -------- | --------------------------------------- |
| `id`              | `uuid`        | NOT NULL | `gen_random_uuid()` (PK)                |
| `conversation_id` | `uuid`        | NOT NULL | — (FK CASCADE to `ai_conversations.id`) |
| `user_id`         | `uuid`        | NOT NULL | — (FK CASCADE to `auth.users.id`)       |
| `role`            | `text`        | NOT NULL | —                                       |
| `content`         | `text`        | NOT NULL | —                                       |
| `created_at`      | `timestamptz` | NOT NULL | `now()`                                 |

**Relationships**: `conversation_id` → `ai_conversations.id`; `user_id` → `auth.users.id`.

**Indexes**: `idx_msg_convo (conversation_id, created_at)`.

**Constraints**: `role`/`content` NOT NULL; **no CHECK/enum constraint on `role`** — it's an unconstrained `text` column, even though the application only ever writes `"user"` or `"assistant"`.

**RLS**: `msg_own`.

**Used by**: AI Chat — full message history for a thread, always fetched with `.limit(40)` from the application (not a DB-level limit).

**Repository/service files**: none — same as `ai_conversations`, inline access from `src/features/coach/functions.ts`.

---

### `memories`

**Purpose**: Long-term semantic memory extracted from coach conversations (and manually created by the user), with vector embeddings for similarity retrieval.

**Columns**:

| Column         | Type                     | Nullable | Default                                                                                                                            |
| -------------- | ------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | `uuid`                   | NOT NULL | `gen_random_uuid()` (PK)                                                                                                           |
| `user_id`      | `uuid`                   | NOT NULL | — (FK CASCADE)                                                                                                                     |
| `category`     | `memory_category` (enum) | NOT NULL | —                                                                                                                                  |
| `content`      | `text`                   | NOT NULL | —                                                                                                                                  |
| `summary`      | `text`                   | NULL     | —                                                                                                                                  |
| `importance`   | `smallint`               | NOT NULL | `3`                                                                                                                                |
| `source`       | `text`                   | NOT NULL | `'coach'`                                                                                                                          |
| `source_ref`   | `uuid`                   | NULL     | — (no FK — not constrained to any specific table since it can reference either an `ai_conversations.id` or a manual-source marker) |
| `metadata`     | `jsonb`                  | NOT NULL | `'{}'::jsonb`                                                                                                                      |
| `embedding`    | `vector(3072)`           | NULL     | —                                                                                                                                  |
| `last_used_at` | `timestamptz`            | NULL     | —                                                                                                                                  |
| `use_count`    | `int`                    | NOT NULL | `0`                                                                                                                                |
| `archived`     | `boolean`                | NOT NULL | `false`                                                                                                                            |
| `created_at`   | `timestamptz`            | NOT NULL | `now()`                                                                                                                            |
| `updated_at`   | `timestamptz`            | NOT NULL | `now()`                                                                                                                            |

**Enum `memory_category`**: `life_event`, `goal`, `relationship`, `routine`, `trigger`, `coping_strategy`, `preference`.

**Relationships**: `user_id` → `auth.users.id`. `source_ref` is an unconstrained UUID, not a true FK.

**Indexes**: `memories_user_category_idx (user_id, category) WHERE archived = false` (partial index); `memories_user_updated_idx (user_id, updated_at DESC)`; `memories_embedding_idx` — HNSW index on `embedding::halfvec(3072)` with `halfvec_cosine_ops`.

**Constraints**: `CHECK (importance BETWEEN 1 AND 5)`.

**RLS**: `Users manage their own memories`.

**Triggers**: `memories_set_updated_at` → `set_updated_at()`.

**Used by**: AI Chat (retrieval before every reply + background extraction after), manual memory management server functions (`src/features/memory/functions.ts` — CRUD, though this has no consuming route today per `docs/DATA_FLOW.md`).

**Repository/service files**: `src/memory/repository.ts` (`memoryRepository`), `src/memory/service.ts` (`memoryService`), `src/memory/retrieval.ts`, `src/memory/extractor.ts`.

---

### `eg_nodes`

**Purpose**: A node in the "emotional knowledge graph" — a mood, trigger, distortion, behavior, intervention, or outcome extracted from a coach message.

**Columns**:

| Column             | Type                  | Nullable | Default                                              |
| ------------------ | --------------------- | -------- | ---------------------------------------------------- |
| `id`               | `uuid`                | NOT NULL | `gen_random_uuid()` (PK)                             |
| `user_id`          | `uuid`                | NOT NULL | — (FK CASCADE)                                       |
| `type`             | `eg_node_type` (enum) | NOT NULL | —                                                    |
| `label`            | `text`                | NOT NULL | —                                                    |
| `normalized_label` | `text`                | NOT NULL | —                                                    |
| `intensity`        | `smallint`            | NULL     | —                                                    |
| `valence`          | `smallint`            | NULL     | —                                                    |
| `properties`       | `jsonb`               | NOT NULL | `'{}'::jsonb`                                        |
| `conversation_id`  | `uuid`                | NULL     | — (no FK — not constrained to `ai_conversations.id`) |
| `message_id`       | `uuid`                | NULL     | — (no FK)                                            |
| `occurred_at`      | `timestamptz`         | NOT NULL | `now()`                                              |
| `created_at`       | `timestamptz`         | NOT NULL | `now()`                                              |
| `updated_at`       | `timestamptz`         | NOT NULL | `now()`                                              |

**Enum `eg_node_type`**: `mood`, `trigger`, `distortion`, `behavior`, `intervention`, `outcome`.

**Relationships**: `user_id` → `auth.users.id`; referenced by `eg_edges.source_id`/`target_id`. `conversation_id`/`message_id` are **unconstrained** UUIDs (no FK to `ai_conversations`/`ai_messages`), despite conceptually referring to them.

**Indexes**: `eg_nodes_user_type_idx (user_id, type, occurred_at DESC)`; `eg_nodes_user_norm_idx (user_id, type, normalized_label)`; `eg_nodes_conversation_idx (conversation_id)`.

**Constraints**: none beyond NOT NULL defaults (no CHECK on `intensity`/`valence` ranges at the DB level — clamping happens only in application code, `src/services/graph/extractor.ts`'s `coerce()`).

**RLS**: `own eg_nodes`.

**Triggers**: `eg_nodes_set_updated_at` → `set_updated_at()`.

**Used by**: AI Chat (write path only — `graphService.extractAndStore`, called from `sendCoachMessage`). **No route reads this table back** — `getGraphAnalytics`/`listGraphNodes` (`src/features/graph/functions.ts`) exist but have no UI consumer (confirmed in `docs/DATA_FLOW.md` §9b).

**Repository/service files**: `src/services/graph/repository.ts` (`graphRepository`), `src/services/graph/service.ts`, `src/services/graph/extractor.ts`.

---

### `eg_edges`

**Purpose**: A directed relationship between two `eg_nodes` (e.g. trigger → mood, distortion → intervention).

**Columns**:

| Column             | Type                      | Nullable | Default                         |
| ------------------ | ------------------------- | -------- | ------------------------------- |
| `id`               | `uuid`                    | NOT NULL | `gen_random_uuid()` (PK)        |
| `user_id`          | `uuid`                    | NOT NULL | — (FK CASCADE)                  |
| `source_id`        | `uuid`                    | NOT NULL | — (FK CASCADE to `eg_nodes.id`) |
| `target_id`        | `uuid`                    | NOT NULL | — (FK CASCADE to `eg_nodes.id`) |
| `relation`         | `eg_edge_relation` (enum) | NOT NULL | —                               |
| `weight`           | `real`                    | NOT NULL | `1.0`                           |
| `recovery_minutes` | `int`                     | NULL     | —                               |
| `properties`       | `jsonb`                   | NOT NULL | `'{}'::jsonb`                   |
| `conversation_id`  | `uuid`                    | NULL     | — (unconstrained)               |
| `message_id`       | `uuid`                    | NULL     | — (unconstrained)               |
| `occurred_at`      | `timestamptz`             | NOT NULL | `now()`                         |
| `created_at`       | `timestamptz`             | NOT NULL | `now()`                         |
| `updated_at`       | `timestamptz`             | NOT NULL | `now()`                         |

**Enum `eg_edge_relation`**: `triggered`, `led_to`, `addressed_by`, `resulted_in`, `followed_by`, `co_occurred`, `used_for`.

**Relationships**: `user_id` → `auth.users.id`; `source_id`/`target_id` → `eg_nodes.id` (both cascade-delete).

**Indexes**: `eg_edges_user_idx (user_id, occurred_at DESC)`; `eg_edges_source_idx (source_id, relation)`; `eg_edges_target_idx (target_id, relation)`.

**Constraints**: `CONSTRAINT eg_edges_distinct CHECK (source_id <> target_id)` — an edge cannot connect a node to itself.

**RLS**: `own eg_edges`.

**Triggers**: `eg_edges_set_updated_at` → `set_updated_at()`.

**Used by**: same as `eg_nodes` — write-only from the app's current usage.

**Repository/service files**: same as `eg_nodes` (`graphRepository`/`graphService`).

---

### `user_profile_insights`

**Purpose**: A single evolving psychographic profile per user, updated incrementally by the coach's background analysis.

**Columns**:

| Column                 | Type          | Nullable | Default                               |
| ---------------------- | ------------- | -------- | ------------------------------------- |
| `user_id`              | `uuid`        | NOT NULL | — (PK; FK CASCADE to `auth.users.id`) |
| `personality`          | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `communication_style`  | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `resilience`           | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `stress_patterns`      | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `emotional_tendencies` | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `values`               | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `recurring_problems`   | `jsonb`       | NOT NULL | `'{}'::jsonb`                         |
| `summary`              | `text`        | NULL     | —                                     |
| `version`              | `int`         | NOT NULL | `0`                                   |
| `update_count`         | `int`         | NOT NULL | `0`                                   |
| `last_updated_at`      | `timestamptz` | NOT NULL | `now()`                               |
| `created_at`           | `timestamptz` | NOT NULL | `now()`                               |
| `updated_at`           | `timestamptz` | NOT NULL | `now()`                               |

**Relationships**: `user_id` → `auth.users.id`, and is itself the PK (1:1 with the user, same shape as `profiles`).

**Indexes**: none beyond the implicit PK index.

**Constraints**: none beyond NOT NULL defaults on the JSONB columns.

**RLS**: `Users manage own profile insights`.

**Triggers**: `user_profile_insights_set_updated_at` → `set_updated_at()`.

**Used by**: AI Chat — read to build the coach's system-prompt "evolving profile" block on every turn; written to by the background `profileService.evolve` step after every non-crisis turn.

**Repository/service files**: `src/services/profile/repository.ts` (`profileRepository`), `src/services/profile/service.ts`, `src/services/profile/updater.ts`.

---

### `intervention_logs`

**Purpose**: A log of a coping intervention attempt, with before/after mood-stress-energy readings, for effectiveness analytics.

**Columns**:

| Column                                            | Type          | Nullable | Default                  |
| ------------------------------------------------- | ------------- | -------- | ------------------------ |
| `id`                                              | `uuid`        | NOT NULL | `gen_random_uuid()` (PK) |
| `user_id`                                         | `uuid`        | NOT NULL | — (FK CASCADE)           |
| `intervention_label`                              | `text`        | NOT NULL | —                        |
| `normalized_label`                                | `text`        | NOT NULL | —                        |
| `category`                                        | `text`        | NULL     | —                        |
| `context`                                         | `text`        | NULL     | —                        |
| `trigger_label`                                   | `text`        | NULL     | —                        |
| `mood_before` / `stress_before` / `energy_before` | `smallint`    | NULL     | —                        | CHECK BETWEEN 1 AND 10 each |
| `emotions_before`                                 | `text[]`      | NULL     | `'{}'::text[]`           |
| `mood_after` / `stress_after` / `energy_after`    | `smallint`    | NULL     | —                        | CHECK BETWEEN 1 AND 10 each |
| `emotions_after`                                  | `text[]`      | NULL     | `'{}'::text[]`           |
| `recovery_minutes`                                | `int`         | NULL     | —                        | CHECK `>= 0`                |
| `effectiveness_score`                             | `smallint`    | NULL     | —                        | CHECK BETWEEN 0 AND 10      |
| `notes`                                           | `text`        | NULL     | —                        |
| `conversation_id`                                 | `uuid`        | NULL     | — (unconstrained, no FK) |
| `metadata`                                        | `jsonb`       | NOT NULL | `'{}'::jsonb`            |
| `started_at`                                      | `timestamptz` | NOT NULL | `now()`                  |
| `completed_at`                                    | `timestamptz` | NULL     | —                        |
| `created_at`                                      | `timestamptz` | NOT NULL | `now()`                  |
| `updated_at`                                      | `timestamptz` | NOT NULL | `now()`                  |

**Relationships**: `user_id` → `auth.users.id`. `conversation_id` is unconstrained.

**Indexes**: `intervention_logs_user_time_idx (user_id, started_at DESC)`; `intervention_logs_user_label_idx (user_id, normalized_label)`.

**Constraints**: 6 range CHECKs (see column table above) + NOT NULL on the two label columns.

**RLS**: `Users manage own intervention logs`.

**Triggers**: `intervention_logs_set_updated_at` → `set_updated_at()`.

**Used by**: **no route currently** (confirmed via grep — no `src/routes/*` file imports `@/features/interventions/functions`). Fully implemented CRUD + effectiveness-ranking backend (`src/features/interventions/functions.ts` → `interventionService` → `interventionRepository`) exists with zero UI callers today.

**Repository/service files**: `src/services/interventions/repository.ts`, `src/services/interventions/service.ts`.

---

### `prediction_snapshots`

**Purpose**: A cached, timestamped snapshot of one computed prediction pattern (bad-days, recurring stressors, seasonal mood, sleep correlation, work stress) for a user.

**Columns**:

| Column         | Type          | Nullable | Default                                                                                           |
| -------------- | ------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `id`           | `uuid`        | NOT NULL | `gen_random_uuid()` (PK)                                                                          |
| `user_id`      | `uuid`        | NOT NULL | — (FK CASCADE)                                                                                    |
| `pattern_type` | `text`        | NOT NULL | — (unconstrained — no CHECK/enum restricting it to the 5 pattern types the app actually produces) |
| `payload`      | `jsonb`       | NOT NULL | `'{}'::jsonb`                                                                                     |
| `confidence`   | `numeric`     | NULL     | —                                                                                                 |
| `sample_size`  | `int`         | NULL     | —                                                                                                 |
| `window_days`  | `int`         | NULL     | —                                                                                                 |
| `computed_at`  | `timestamptz` | NOT NULL | `now()`                                                                                           |
| `created_at`   | `timestamptz` | NOT NULL | `now()`                                                                                           |
| `updated_at`   | `timestamptz` | NOT NULL | `now()`                                                                                           |

**Relationships**: `user_id` → `auth.users.id`.

**Indexes**: `idx_prediction_snapshots_user (user_id, pattern_type, computed_at DESC)`.

**Constraints**: NOT NULL on `pattern_type` only.

**RLS**: `prediction_snapshots_own`.

**Triggers**: `prediction_snapshots_updated` → `set_updated_at()`.

**Used by**: **no route currently** — same situation as `intervention_logs`: `predictionService.computeAndPersist` (`src/services/prediction/service.ts`) would write here if called, but `computePredictions`/`listPredictionSnapshots` (`src/features/prediction/functions.ts`) have no UI consumer.

**Repository/service files**: `src/services/prediction/repository.ts`, `src/services/prediction/service.ts`.

---

## 5. Database Functions

13 functions exist, all `public` schema, all `CREATE OR REPLACE FUNCTION`. None are `SECURITY DEFINER` except the two auth/trigger utilities (marked below) — every analytics/search RPC is `SECURITY INVOKER` (the default) so RLS on the underlying tables still applies to the calling user.

| Function                                                                                     | Language | Security                                                                                                                                 | Purpose                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `handle_new_user()`                                                                          | plpgsql  | **`SECURITY DEFINER`**, `search_path = public`                                                                                           | Trigger function; inserts a `profiles` row on new `auth.users` insert. `EXECUTE` revoked from `public`/`anon`/`authenticated` (migration `20260714213335`) — only invokable as the trigger owner. |
| `set_updated_at()`                                                                           | plpgsql  | default (invoker), `SET search_path = public` (redefined in `20260714213335` to add this, from a version without it in `20260714213314`) | Trigger function; sets `NEW.updated_at = now()`. `EXECUTE` also revoked from `public`/`anon`/`authenticated`.                                                                                     |
| `match_memories(p_user_id, query_embedding, match_count, min_similarity, filter_categories)` | sql      | `STABLE SECURITY INVOKER`                                                                                                                | pgvector cosine-similarity search over `memories`, RLS-scoped                                                                                                                                     |
| `touch_memories_used(p_user_id, p_ids[])`                                                    | sql      | (invoker)                                                                                                                                | Bumps `use_count`/`last_used_at` on the given memory ids                                                                                                                                          |
| `eg_top_nodes(p_user_id, p_type, p_since, p_limit)`                                          | sql      | `STABLE`                                                                                                                                 | Top `normalized_label`s for a node type, with occurrence count and avg intensity                                                                                                                  |
| `eg_avg_recovery(p_user_id, p_since)`                                                        | sql      | `STABLE`                                                                                                                                 | Average `recovery_minutes` per intervention label, from `resulted_in` edges                                                                                                                       |
| `intervention_effectiveness(p_user_id, p_since, p_min_sessions, p_limit)`                    | sql      | `STABLE SECURITY INVOKER`                                                                                                                | Ranked intervention effectiveness aggregate                                                                                                                                                       |
| `intervention_effectiveness_by_trigger(p_user_id, p_since, p_min_sessions)`                  | sql      | `STABLE SECURITY INVOKER`                                                                                                                | Same, grouped by `trigger_label`                                                                                                                                                                  |
| `predict_bad_days_by_dow(p_user_id, p_since, p_bad_threshold)`                               | sql      | `STABLE`                                                                                                                                 | Mood aggregates grouped by day-of-week                                                                                                                                                            |
| `predict_recurring_stressors(p_user_id, p_since, p_min_occurrences, p_limit)`                | sql      | `STABLE`                                                                                                                                 | Union of intervention trigger labels + graph trigger nodes, grouped                                                                                                                               |
| `predict_seasonal_mood(p_user_id, p_since)`                                                  | sql      | `STABLE`                                                                                                                                 | Mood/energy/stress/sleep aggregates grouped by month                                                                                                                                              |
| `predict_sleep_mood_correlation(p_user_id, p_since)`                                         | sql      | `STABLE`                                                                                                                                 | Day-lagged `corr()` between sleep and next-day mood                                                                                                                                               |
| `predict_work_stress(p_user_id, p_since)`                                                    | sql      | `STABLE`                                                                                                                                 | Regex keyword match for "work stress" across interventions/graph/journal, with peak-hour mode                                                                                                     |

All 11 non-trigger functions above are present with matching argument/return shapes in `src/integrations/supabase/types.ts`'s `Functions` block (verified in §1) — the two trigger functions (`handle_new_user`, `set_updated_at`) are correctly absent from that block, since Supabase's type generator excludes functions returning `trigger`.

**No stored procedures** (`CREATE PROCEDURE`) exist — every piece of server-side logic is a `FUNCTION`.

---

## 6. Triggers

11 triggers exist:

| Trigger                                | Table                   | Timing          | Function            |
| -------------------------------------- | ----------------------- | --------------- | ------------------- |
| `on_auth_user_created`                 | `auth.users`            | `AFTER INSERT`  | `handle_new_user()` |
| `profiles_updated`                     | `profiles`              | `BEFORE UPDATE` | `set_updated_at()`  |
| `journal_updated`                      | `journal_entries`       | `BEFORE UPDATE` | `set_updated_at()`  |
| `thoughts_updated`                     | `thought_records`       | `BEFORE UPDATE` | `set_updated_at()`  |
| `convo_updated`                        | `ai_conversations`      | `BEFORE UPDATE` | `set_updated_at()`  |
| `memories_set_updated_at`              | `memories`              | `BEFORE UPDATE` | `set_updated_at()`  |
| `eg_nodes_set_updated_at`              | `eg_nodes`              | `BEFORE UPDATE` | `set_updated_at()`  |
| `eg_edges_set_updated_at`              | `eg_edges`              | `BEFORE UPDATE` | `set_updated_at()`  |
| `user_profile_insights_set_updated_at` | `user_profile_insights` | `BEFORE UPDATE` | `set_updated_at()`  |
| `intervention_logs_set_updated_at`     | `intervention_logs`     | `BEFORE UPDATE` | `set_updated_at()`  |
| `prediction_snapshots_updated`         | `prediction_snapshots`  | `BEFORE UPDATE` | `set_updated_at()`  |

**Notably absent**: `mood_entries`, `habits`, `habit_logs`, and `exercise_progress` have **no `updated_at`-maintaining trigger** — consistent with those four tables not having an `updated_at` column at all (they're treated as append-only/immutable at the schema level).

---

## 7. Views

**None.** `Views: { [_ in never]: never }` in the generated types, and no `CREATE VIEW`/`CREATE MATERIALIZED VIEW` statement appears in any migration.

## 8. Stored Procedures

**None**, as distinct from functions — see §5.

---

## 9. Supabase Configuration

- `supabase/config.toml` contains only `project_id = "tplejimvmqwiotvdvzvj"` — no local `[auth]`, `[api]`, `[db]`, `[storage]`, or `[edge_functions]` blocks are defined in-repo, meaning **all such settings live on the Supabase Cloud dashboard and are UNKNOWN from the repository alone** (e.g. email templates, OAuth provider configuration, JWT expiry, rate limits).
- No `supabase/seed.sql` file exists.
- No Supabase Edge Functions exist in this repository (`supabase/functions/` is absent) — all server-side logic beyond SQL functions/triggers lives in the TanStack Start server (`src/features/*/functions.ts`), not in Supabase Edge Functions.
- API keys used by the app (`.env`): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (server), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (client build-time), `VITE_SUPABASE_PROJECT_ID` (used by `src/lib/mcp/index.ts` to build the OAuth issuer URL). The client code (`src/integrations/supabase/client.ts`) has explicit handling for both the new `sb_publishable_`/`sb_secret_` opaque key format and the legacy JWT-format key.

---

## 10. Row Level Security Policies

**Every one of the 15 tables has RLS enabled** (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) and **exactly one policy each**, uniformly shaped `FOR ALL USING (auth.uid() = <owner column>) WITH CHECK (auth.uid() = <owner column>)` — i.e. a single combined policy covering `SELECT`/`INSERT`/`UPDATE`/`DELETE` alike, rather than separate policies per operation. The owner column is `id` for `profiles` and `user_id` for every other table. No table has row-level restrictions beyond ownership (e.g. no read-only/admin/shared-visibility policies exist anywhere).

Every table also has two explicit `GRANT` statements: `GRANT SELECT, INSERT, UPDATE, DELETE ... TO authenticated` and `GRANT ALL ... TO service_role`. There is no `anon` grant on any table — unauthenticated requests are blocked at the grant level before RLS is even evaluated. As noted in §1, nothing in the current application code authenticates as `service_role`, so those grants exist in the schema but have no verified consumer within this repository.

---

## 11. Authentication-Related Database Structures

- **`auth.users`** — managed entirely by Supabase Auth; not defined in this repo's migrations (standard Supabase-managed schema).
- **`handle_new_user()`** trigger function + `on_auth_user_created` trigger — the only application-defined touchpoint on `auth.users`, auto-creating a `profiles` row on signup, seeded from `raw_user_meta_data->>'preferred_name'` or the email's local part.
- Every `user_id`/`id` FK in every `public` table points to `auth.users(id) ON DELETE CASCADE` — deleting a Supabase Auth user cascades through **every single table** in the schema (a full, automatic account-data wipe at the database level, distinct from — and more thorough than — the application's own "Delete all my data" button in Settings, which only issues manual deletes against 7 of the 15 tables; see §24).
- No custom roles, no custom claims tables, no separate `sessions`/`refresh_tokens` tables are defined in `public` (all of that is inside Supabase's managed `auth` schema, outside this repo's migrations).

---

## 12. Storage Buckets and Policies

**None exist.** No `storage.buckets` insert, no bucket-policy SQL appears in any migration, and no application code calls `supabase.storage.*` anywhere in `src/` (verified by grep — zero matches for `.storage.`). File upload/storage is not a feature of the current implementation.

---

## 13. Existing Migrations

| File                             | Date (from filename)          | Contents                                                                                                                                                                                                                                                |
| -------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20260714213314_1ce3a3ba-...sql` | 2026-07-14                    | Initial schema: `profiles`, `mood_entries`, `journal_entries`, `thought_records`, `habits`, `habit_logs`, `exercise_progress`, `ai_conversations`, `ai_messages`; `handle_new_user()`, `set_updated_at()` (v1); all initial RLS policies/grants/indexes |
| `20260714213335_b83acad5-...sql` | 2026-07-14 (21 seconds later) | Redefines `set_updated_at()` with `SET search_path = public`; revokes `EXECUTE` on both trigger functions from `public`/`anon`/`authenticated`                                                                                                          |
| `20260716193926_aaa74d85-...sql` | 2026-07-16                    | Enables `vector` extension; creates `memory_category` enum, `memories` table, its HNSW index, `match_memories()`, `touch_memories_used()`                                                                                                               |
| `20260717140233_7425474c-...sql` | 2026-07-17                    | Creates `eg_node_type`/`eg_edge_relation` enums, `eg_nodes`, `eg_edges`, their indexes/triggers/RLS, `eg_top_nodes()`, `eg_avg_recovery()`                                                                                                              |
| `20260717141433_89811849-...sql` | 2026-07-17                    | Creates `user_profile_insights`                                                                                                                                                                                                                         |
| `20260718081240_d11498df-...sql` | 2026-07-18                    | Creates `intervention_logs`, its CHECK constraints/indexes, `intervention_effectiveness()`, `intervention_effectiveness_by_trigger()`                                                                                                                   |
| `20260718081723_c51b3f43-...sql` | 2026-07-18                    | Creates `prediction_snapshots`, `predict_bad_days_by_dow()`, `predict_recurring_stressors()`, `predict_seasonal_mood()`, `predict_sleep_mood_correlation()`, `predict_work_stress()`                                                                    |

All 7 migrations are additive (no `ALTER TABLE ... DROP COLUMN`, no destructive changes) — the schema has only ever grown since its initial migration.

---

## 14. How the Application Accesses the Database

Two coexisting patterns, documented in depth in `docs/DEPENDENCY_GRAPH.md` and `docs/DATA_FLOW.md`:

- **Direct client access** (Pattern B): `src/integrations/supabase/client.ts` (browser) is imported directly by 11 of 14 route files, which issue `supabase.from(...)` calls straight from `useQuery`/`useMutation`. This is the dominant pattern for `profiles`, `mood_entries`, `journal_entries`, `thought_records`, `habits`, `habit_logs`, `exercise_progress`. RLS is the only access control on this path.
- **Server-fn mediated access** (Pattern A): `src/routes/_authenticated/{coach.index,coach.$id,insights}.tsx` call `createServerFn`s in `src/features/*/functions.ts`, which run behind `requireSupabaseAuth` (`src/integrations/supabase/auth-middleware.ts`) and use a server-instantiated Supabase client (`src/integrations/supabase/client.server.ts` provides the shape; the auth middleware constructs its own request-scoped client with the caller's bearer token). This is the only path used for `ai_conversations`, `ai_messages`, `memories`, `eg_nodes`, `eg_edges`, `user_profile_insights`, and (if it had a UI consumer) `intervention_logs`/`prediction_snapshots`.
- **A third, independent path**: `src/lib/mcp/tools/*.ts` (the Lovable MCP server) constructs its own Supabase client per-call via `src/lib/mcp/supabase-for-user.ts` (a third client instantiation pattern, separate from both the browser client and the auth-middleware's server client), and queries `mood_entries`, `journal_entries`, `thought_records`, `habits`, `habit_logs` directly — completely independently of both patterns above.

No table in this schema is accessed through only one of these paths exclusively except the AI-subsystem tables (server-fn only) and the graph/intervention/prediction tables (server-fn only, currently unconsumed).

---

## 15. Repository/Service Files per Table

| Table                   | Repository/service file(s)                                                          | Or: direct access from                                                          |
| ----------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `profiles`              | _(none)_                                                                            | `dashboard.tsx`, `settings.tsx`, `onboarding.tsx`, `route.tsx`, `coach.$id.tsx` |
| `mood_entries`          | _(none)_                                                                            | `mood.tsx`, `dashboard.tsx`, `insights/functions.ts` (inline), MCP tools        |
| `journal_entries`       | _(none)_                                                                            | `journal.tsx`, `insights/functions.ts` (inline), MCP tools                      |
| `thought_records`       | _(none)_                                                                            | `thought-records.tsx`, `insights/functions.ts` (inline), MCP tools              |
| `habits`                | _(none)_                                                                            | `habits.tsx`, MCP tools                                                         |
| `habit_logs`            | _(none)_                                                                            | `habits.tsx`, MCP tools                                                         |
| `exercise_progress`     | _(none)_                                                                            | `exercises.tsx`, `insights/functions.ts` (inline)                               |
| `ai_conversations`      | _(none — inline in feature fn)_                                                     | `src/features/coach/functions.ts`                                               |
| `ai_messages`           | _(none — inline in feature fn)_                                                     | `src/features/coach/functions.ts`                                               |
| `memories`              | `src/memory/repository.ts`, `src/memory/service.ts`                                 | —                                                                               |
| `eg_nodes`, `eg_edges`  | `src/services/graph/repository.ts`, `src/services/graph/service.ts`                 | —                                                                               |
| `user_profile_insights` | `src/services/profile/repository.ts`, `src/services/profile/service.ts`             | —                                                                               |
| `intervention_logs`     | `src/services/interventions/repository.ts`, `src/services/interventions/service.ts` | —                                                                               |
| `prediction_snapshots`  | `src/services/prediction/repository.ts`, `src/services/prediction/service.ts`       | —                                                                               |

## 16. Feature Dependency per Table

| Table                             | Depended on by (feature)                                                        |
| --------------------------------- | ------------------------------------------------------------------------------- |
| `profiles`                        | Authentication, Onboarding, Dashboard, Settings, AI Chat (tone)                 |
| `mood_entries`                    | Mood Tracking, Dashboard, Weekly Insights, Analytics (predictions — unconsumed) |
| `journal_entries`                 | Journaling, Weekly Insights, Analytics (predictions — unconsumed)               |
| `thought_records`                 | Thought Records page, Weekly Insights                                           |
| `habits`, `habit_logs`            | Habit Tracking                                                                  |
| `exercise_progress`               | Exercises page, Weekly Insights                                                 |
| `ai_conversations`, `ai_messages` | AI Chat                                                                         |
| `memories`                        | AI Chat (retrieval + extraction), manual memory CRUD (unconsumed by UI)         |
| `eg_nodes`, `eg_edges`            | AI Chat (write-only), Analytics/graph (unconsumed)                              |
| `user_profile_insights`           | AI Chat (read + write)                                                          |
| `intervention_logs`               | Recommendations (fully unconsumed by UI)                                        |
| `prediction_snapshots`            | Analytics/predictions (fully unconsumed by UI)                                  |

---

## 17. Potential Database Inconsistencies or Technical Debt

Verified findings, not assumptions:

1. **`streak` and `last_check_in` on `profiles` are dead columns.** Both are defined with defaults and displayed on the Dashboard (`profile?.streak ?? 0`), but no `UPDATE profiles SET streak` or `SET last_check_in` exists anywhere in `src/` — they are permanently `0`/`NULL` for every user in the current implementation.
2. **`journal_entries.themes` and `journal_entries.detected_mood` are dead columns** — schema suggests intended AI enrichment, but no code path (including the AI pipeline documented in `docs/AI_FLOW.md`) ever writes to them.
3. **`exercise_progress.reflection` is a dead column** — no UI collects it; every insert omits it, leaving it `NULL`.
4. **`habits.icon` and `habits.target_per_week` are effectively dead** — the UI never sets a custom icon or target; every habit relies on the column defaults.
5. **`ai_messages.role` has no CHECK/enum constraint** at the database level, despite only two values (`"user"`, `"assistant"`) ever being written — validation is entirely application-side.
6. **`profiles.ai_tone` has no CHECK/enum constraint**, despite the UI offering exactly 4 fixed options (`gentle`, `encouraging`, `direct`, `coach`) — any string could be written directly (e.g. via the direct-client path).
7. **`prediction_snapshots.pattern_type` has no CHECK/enum constraint**, despite only 5 known values being produced by application code.
8. **Several UUID columns intended to reference other tables are not real foreign keys**: `memories.source_ref`, `eg_nodes.conversation_id`/`message_id`, `eg_edges.conversation_id`/`message_id`, `intervention_logs.conversation_id`. None of these have a `REFERENCES` clause, so referential integrity for these "soft references" is entirely application-trusted.
9. **No range CHECK constraints on several numeric columns the UI already restricts client-side**: `mood_entries.{mood,energy,sleep,stress}` (UI: 1–10, DB: unconstrained), `thought_records.{emotion_intensity,new_intensity}` (UI: 0–100, DB: unconstrained), `eg_nodes.{intensity,valence}` (clamped only in `src/services/graph/extractor.ts`'s `coerce()`, not in SQL).
10. **Two tables are fully built end-to-end with zero UI consumers**: `intervention_logs` and `prediction_snapshots` both have complete migrations, RLS, indexes, repository/service/feature-fn layers — but no route in `src/routes/` calls any of their server functions (verified by grep in `docs/DATA_FLOW.md`). Their tables will remain empty in practice under the current implementation.
11. **`ai_conversations`/`ai_messages` are the only "core" tables with no dedicated repository file** — every other multi-consumer table (memory, graph, profile, interventions, predictions) has a `repository.ts`; these two are queried inline inside `src/features/coach/functions.ts` instead.
12. **The same five tables (`mood_entries`, `journal_entries`, `thought_records`, `habits`/`habit_logs`) are queried through two entirely independent code paths** — the route components and the MCP tools (`src/lib/mcp/tools/*.ts`) — with no shared repository between them, so a schema or business-rule change to any of these tables must be made in two unrelated places to stay consistent.
13. **`src/integrations/supabase/types.ts` is fully accurate and complete** for every table and RPC function in the current schema (verified column-by-column in §1) — repository code that still uses `as never`/loose casts around Supabase calls for tables like `memories`, `intervention_logs`, `prediction_snapshots`, `eg_nodes`/`eg_edges` (e.g. in `src/memory/repository.ts`, `src/services/interventions/repository.ts`) is therefore **not compensating for a genuine typing gap** — the underlying `Database` type already supports these tables correctly. This is worth flagging precisely because it contradicts an assumption made in this repository's own earlier internal notes (`docs/PROJECT_STRUCTURE.md`, `docs/DEPENDENCY_GRAPH.md`) that the generated types were stale; direct verification here shows they are not.
14. **Cascading deletes are broader than the application's own delete flow.** Every table cascades from `auth.users` deletion, meaning a Supabase-Auth-level user deletion removes all 15 tables' rows automatically — but the app's own Settings "Delete all my data" button (documented in earlier analysis) only issues manual deletes against a subset of tables and never deletes the `auth.users` row itself, so the two deletion paths behave differently even though the schema is fully capable of a complete cascade.
15. **`memories.embedding` is `vector(3072)`**, matching `gemini-embedding-2`'s output dimensionality both before and after the AI-gateway provider migration documented in `docs/LOVABLE_MIGRATION_PLAN.md`/`docs/AI_FLOW.md` — no dimension mismatch was introduced by that migration, since only the transport changed, not the embedding model.
16. **`service_role` grants exist on every table but are unused by any verified code path** in this repository — every `GRANT ALL ... TO service_role` statement has no corresponding `service_role`-authenticated client anywhere in `src/`. Whether Supabase Cloud dashboard operations, background jobs, or other out-of-repo tooling uses this role is **UNKNOWN**.
