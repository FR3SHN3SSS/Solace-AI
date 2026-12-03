# Solace — Dependency Graph

> **Status (2026-12-01): reference snapshot, not live truth.** Written Aug-Sep 2026 and verified against code at that time, before most of the Lovable removal. Where this disagrees with the code, the code wins. Known stale areas: Lovable OAuth / MCP / error-reporting descriptions (removed or scheduled for removal), the Supabase project ref (now `tplejimvmqwiotvdvzvj`), and any claim that generated Supabase types are current (46 `as never` casts exist). Refresh a section only when a task changes that subsystem; see `docs/ARCHITECTURE.md` for the maintained current-state summary.

This document maps the actual, verified import relationships between modules and layers in the current codebase (all edges below were confirmed by grepping every `import` statement in `src/`, not inferred). It documents the architecture as it exists — it does not propose changes to it.

---

## 1. High-Level Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│  src/routes/                                                         │
│  (TanStack Router file-routes — pages, layout guards)                │
│                                                                       │
│   ┌───────────────┐         ┌──────────────────────────────────┐    │
│   │ 3 routes use  │         │ 11 routes call Supabase directly  │    │
│   │ features/*    │         │ (dashboard, mood, journal,        │    │
│   │ (coach, coach │         │  thought-records, habits,         │    │
│   │  index,       │         │  exercises, settings, onboarding, │    │
│   │  insights)    │         │  auth, reset-password, __root,    │    │
│   └───────┬───────┘         │  _authenticated/route, oauth-     │    │
│           │                 │  consent)                         │    │
│           │                 └────────────────┬───────────────────┘   │
└───────────┼──────────────────────────────────┼───────────────────────┘
            ▼                                  │
┌──────────────────────────────┐               │
│ src/features/*/functions.ts   │               │
│ (createServerFn RPCs:         │               │
│  auth middleware + zod input) │               │
│  coach, graph, insights,      │               │
│  interventions, memory,       │               │
│  prediction, profile          │               │
└───────────────┬───────────────┘               │
                │                                │
                ▼                                │
┌──────────────────────────────────────────┐     │
│ src/services/<domain>/service.ts          │     │
│ (business logic — graph, interventions,   │     │
│  prediction, profile, coach/crisis)       │     │
│           │                               │     │
│           ▼                               │     │
│ src/services/<domain>/repository.ts       │     │
│ (Supabase queries + RPC calls only)       │     │
└───────────────┬────────────────────────────┘    │
                │                                  │
┌───────────────┼─────────────────────────┐        │
│ src/memory/    ▼                         │        │
│  service.ts → repository.ts / extractor.ts/embeddings.ts │
│  retrieval.ts → service.ts                │        │
└───────────────┬────────────────────────────┘        │
                │                                       │
                ▼                                       ▼
┌──────────────────────────────────────────────────────────────────────┐
│ src/integrations/supabase/                                           │
│  client.ts (browser) · client.server.ts · auth-middleware.ts ·       │
│  auth-attacher.ts · types.ts                                         │
└───────────────────────────────┬────────────────────────────────────┘
                                 ▼
                          Supabase Cloud
                    (Postgres · RLS · pgvector · RPCs)

┌──────────────────────────────────────────────────────────────────────┐
│ src/ai/gateway.ts  ← called directly by features/coach,               │
│ (LLM + embeddings)   features/insights, memory/embeddings.ts          │
│                       NOT called by memory/extractor.ts,              │
│                       services/graph/extractor.ts,                    │
│                       services/profile/updater.ts (see §5)            │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│ src/lib/mcp/  (independent branch — bypasses services/ entirely)      │
│  routes/mcp.ts, [.mcp]/*, [.well-known]/* ─▶ lib/mcp/index.ts         │
│  ─▶ lib/mcp/tools/*.ts ─▶ lib/mcp/supabase-for-user.ts                │
│  ─▶ @supabase/supabase-js (own client, not integrations/supabase/*)   │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│ src/components/ui/*  ←  src/components/*  ←  src/routes/*            │
│ (shadcn primitives)     (breathing-player)                            │
│  all → src/lib/utils.ts (cn helper)                                   │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│ "Shim" layer — re-exports only, zero internal consumers today:        │
│  src/services/*.ts (top-level) · src/repositories/*.ts ·              │
│  src/types/*.ts · src/memory/index.ts                                 │
│  src/analytics/*.ts  ⚠ one of these (insights.ts) re-exports UPWARD   │
│  from src/features/insights/functions.ts — see §4                     │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 2. Layer Responsibilities

| Layer                                                            | Responsibility                                                                                                      | Should call                                                             | Should be called by                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `routes/`                                                        | Page rendering, TanStack Query wiring, route guards                                                                 | `features/*/functions.ts` (intended)                                    | Framework router only                                                                                   |
| `features/*/functions.ts`                                        | `createServerFn` RPC surface: auth middleware, Zod validation, thin delegation                                      | `services/<domain>/service.ts`, `memory/service.ts`, `ai/gateway.ts`    | `routes/`                                                                                               |
| `services/<domain>/service.ts`                                   | Business logic, orchestration, derived values, best-effort side effects                                             | `services/<domain>/repository.ts`, sibling `extractor.ts`/`updater.ts`  | `features/*/functions.ts`                                                                               |
| `services/<domain>/repository.ts`                                | Supabase table/RPC access, the only place table names should appear                                                 | `integrations/supabase/types.ts` (types only) + a passed-in client      | `service.ts` in the same domain                                                                         |
| `memory/`                                                        | Long-term semantic memory (embeddings, retrieval, extraction) — same shape as `services/<domain>`, older convention | `ai/gateway.ts` (via `embeddings.ts`), `integrations/supabase/types.ts` | `features/coach`, `features/memory`                                                                     |
| `ai/`                                                            | Sole intended LLM/embedding integration point                                                                       | External Gemini API only                                                | `features/coach`, `features/insights`, `memory/embeddings.ts` (intended: also the 3 extractors, see §5) |
| `integrations/`                                                  | Platform client boundaries (Supabase, Lovable OAuth)                                                                | External SDKs (`@supabase/supabase-js`, `@lovable.dev/cloud-auth-js`)   | `routes/`, `features/*` (middleware), `lovable/index.ts` only from `routes/auth.tsx`                    |
| `lib/`                                                           | Cross-cutting utilities + the MCP server sub-tree                                                                   | `@lovable.dev/mcp-js`, `integrations/supabase/types.ts` (types only)    | `components/ui/*` (`utils.ts`), `routes/*` (`exercises.ts`, `mcp/*`)                                    |
| `components/`                                                    | UI — primitives (`ui/`) and one domain component (`breathing-player.tsx`)                                           | `lib/utils.ts`, Radix, `lib/exercises.ts` (types only)                  | `routes/*`, other `components/*`                                                                        |
| `hooks/`                                                         | Browser-only React hooks                                                                                            | React only                                                              | `components/ui/sidebar.tsx`                                                                             |
| `types/`, `services/*.ts`, `repositories/*.ts`, `analytics/*.ts` | Re-export shims, no logic of their own                                                                              | Their canonical target module                                           | Nothing today (see §6)                                                                                  |
| `supabase/migrations/`                                           | Schema source of truth                                                                                              | —                                                                       | `repository.ts` files (via the running Postgres instance, not code import)                              |

---

## 3. Dependency Direction

The intended rule is strictly **top-down, one direction**: `routes → features → services → repositories → integrations → external`, with `memory/` and `ai/` as sibling branches callable from `features/`.

**Confirmed by grep** (`grep -rn '^import.*from "@/routes'` across all of `src/`): **nothing imports from `src/routes/`.** Routes are correctly leaves in the graph — this direction is never violated.

**Confirmed**: no `services/<domain>/repository.ts` imports its own `service.ts` back, and no `service.ts` imports a `features/*/functions.ts` — the core service/repository split is directionally clean everywhere it's used.

**Confirmed exception to the intended direction**: `src/analytics/insights.ts` re-exports from `@/features/insights/functions` — i.e. a module positioned as a peer of `services/`/`repositories/` (lower/parallel layer) reaches _up_ into `features/` (the controller layer) instead of down into a `service.ts`. This isn't a cycle (nothing imports `analytics/insights.ts` in turn — see §6), but it inverts the direction rule for that one edge. `analytics/graph.ts` and `analytics/prediction.ts`, by contrast, correctly point at `services/graph/service.ts` and `services/prediction/service.ts` respectively — so the inconsistency is local to one file, not the whole `analytics/` folder.

**Confirmed, out-of-band exception**: 11 of 14 route files import `@/integrations/supabase/client` directly, skipping `features/` and `services/` entirely for their data access (full list in §5). This is a direction _bypass_ (skipping layers) rather than a direction _inversion_ (going backward) — routes are still only reaching down, just further down than intended.

---

## 4. Circular Dependency Analysis

**No import cycles were found** anywhere in `src/` (verified by tracing every internal `@/` and relative import edge). Specifically checked and clear:

- `services/graph/service.ts → {extractor, repository, types}` — none of those import back into `service.ts`.
- `services/profile/service.ts → {repository, updater, types}` — same, no back-edges.
- `services/interventions/service.ts → {repository, types}` — clean.
- `services/prediction/service.ts → {repository}` — clean.
- `memory/service.ts → {repository, embeddings, extractor}` and `memory/retrieval.ts → {service, types}` — `retrieval.ts` depends on `service.ts`, but `service.ts` does not depend on `retrieval.ts` back, so this is a one-way chain (`retrieval → service → repository`), not a cycle.
- `memory/index.ts` (barrel) re-exports from `./types`, `./service`, `./repository`, `./retrieval` — a fan-out, not a cycle, since none of those four import `index.ts`.
- `integrations/lovable/index.ts → integrations/supabase/client.ts` — one-way, `client.ts` does not import `lovable/index.ts` back.

The absence of cycles is a structural strength of the current codebase: every layer's dependencies form a DAG (directed acyclic graph), which is what makes the layer table in §2 meaningful in the first place.

---

## 5. Tight Coupling Analysis

- **`ai/gateway.ts` transport duplicated in 3 places instead of imported.** `src/memory/extractor.ts`, `src/services/graph/extractor.ts`, and `src/services/profile/updater.ts` each hand-roll their own `fetch()` call to an LLM chat-completion endpoint with their own API-key env-var read, instead of importing `chatJson()` from `src/ai/gateway.ts` (which `features/coach/functions.ts` and `features/insights/functions.ts` do correctly). This is tight coupling to a specific HTTP shape in three independent places rather than coupling to one shared abstraction — a change to the LLM provider's request/response format has to be made four times (once in `gateway.ts`, three more in the extractors) instead of once. As of this writing this has produced a live inconsistency: `gateway.ts` now targets Google's native Gemini API (`GEMINI_API_KEY`) while the three extractors still target the old Lovable AI Gateway URL (`LOVABLE_API_KEY`) — two different providers coexist across what is meant to be a single integration boundary.
- **11 of 14 routes are tightly coupled to `@/integrations/supabase/client` and to Postgres table names directly**, rather than to a `features/*/functions.ts` abstraction: `dashboard.tsx`, `mood.tsx`, `journal.tsx`, `thought-records.tsx`, `habits.tsx`, `exercises.tsx`, `settings.tsx`, `onboarding.tsx`, `auth.tsx`, `reset-password.tsx`, `_authenticated/route.tsx` (plus `__root.tsx` and `[.]lovable.oauth.consent.tsx` for auth-session reads only). Only `coach.index.tsx`, `coach.$id.tsx`, and `insights.tsx` go through `features/`. This means a schema change to `mood_entries`, `journal_entries`, `thought_records`, `habits`, `habit_logs`, or `exercise_progress` (or their RLS policies) has direct blast radius into route components, with no service-layer indirection to absorb it — those five tables also have **no repository at all**, so there is no single place their access pattern is defined.
- **`lib/mcp/tools/*.ts` are tightly coupled to raw table access via `supabase-for-user.ts`**, independently of both the routes above and the `services/<domain>/repository.ts` layer. `log-mood-entry.ts`, `list-mood-entries.ts`, `list-journal-entries.ts`, `create-journal-entry.ts`, `list-thought-records.ts`, `list-habits.ts`, `log-habit.ts` each construct their own `.from("table_name")` calls. Combined with the previous point, `mood_entries`/`journal_entries`/`habits`/`thought_records` each have **two independent, unsynchronized access implementations** (route + MCP tool) rather than one.
- **`coach.$id.tsx` is coupled to both layers in the same file** — it uses `features/coach/functions.ts` for the chat RPCs but reaches into `@/integrations/supabase/client` inline (`supabase.from("profiles").select("ai_tone")`) inside its send-mutation to read a single field. A smaller-scale instance of the same pattern as the point above.
- **The MCP sub-tree is coupled to `@lovable.dev/mcp-js` at 9 import sites** (`lib/mcp/index.ts` + all 7 tool files + the type import in `supabase-for-user.ts`), plus 4 auto-generated route files import `@lovable.dev/mcp-js/stacks/tanstack`. This is the single most concentrated external-package coupling point in the codebase — any change to that package's API surface touches 13 files.
- **`vite.config.ts` is coupled to `@lovable.dev/vite-tanstack-config`** for its entire `defineConfig` shape (2 of 2 top-level imports), meaning the build configuration for the whole app currently has zero definition outside that one Lovable-owned package.

---

## 6. Shared Modules

Modules imported from many otherwise-unrelated places — the codebase's true common dependencies:

| Module                                                                 | Imported by (count)                                                                                                                                                                     | Nature of sharing                                                                                     |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/lib/utils.ts` (`cn`)                                              | 43 files, all under `components/ui/` and `components/`                                                                                                                                  | Pure utility, zero state, safe fan-in                                                                 |
| `src/integrations/supabase/client.ts`                                  | 14 files across `routes/`                                                                                                                                                               | The dominant shared data-access entry point (see §5 for why this is also a coupling concern)          |
| `src/integrations/supabase/types.ts`                                   | 13 files across `services/*/repository.ts`, `memory/*`, `lib/mcp/supabase-for-user.ts`                                                                                                  | Shared `Database` type definitions — correctly consumed as types-only in every repository             |
| `src/integrations/supabase/auth-middleware.ts` (`requireSupabaseAuth`) | 7 of 7 `features/*/functions.ts` files                                                                                                                                                  | The single, consistently-applied auth gate for every server-fn — a genuine architectural anchor point |
| `src/components/ui/button.tsx`                                         | 5 other `components/ui/*` files (`alert-dialog`, `calendar`, `carousel`, `pagination`, `sidebar`)                                                                                       | Primitive composition, expected shadcn pattern                                                        |
| `src/ai/gateway.ts`                                                    | `features/coach`, `features/insights`, `memory/embeddings.ts` (3 direct); _should_ also be `memory/extractor.ts`, `services/graph/extractor.ts`, `services/profile/updater.ts` (see §5) | The intended single LLM boundary — under-shared relative to its design intent                         |
| `zod`                                                                  | 13 files, primarily `features/*/functions.ts` input validators                                                                                                                          | Consistent validation approach across the RPC layer                                                   |
| `@supabase/supabase-js` (types)                                        | 12 files, every `repository.ts` + `lib/mcp/supabase-for-user.ts`                                                                                                                        | Expected — the ORM/client library for the entire data layer                                           |

---

## 7. External Dependencies

Grouped by role (from `package.json`, current state — **not yet updated by the in-progress Lovable-removal effort tracked in `docs/LOVABLE_MIGRATION_PLAN.md`**):

**Framework / runtime**: `@tanstack/react-start`, `@tanstack/react-router`, `@tanstack/router-plugin`, `@tanstack/react-query`, `react`, `react-dom`, `vite` (devDep), `nitro` (devDep), `vite-tsconfig-paths`.

**Backend/data**: `@supabase/supabase-js`.

**AI**: `ai`, `@ai-sdk/react`, `@ai-sdk/openai-compatible` — installed but, per prior audit, imported nowhere in `src/`; `src/ai/gateway.ts` calls Gemini via raw `fetch` instead.

**Lovable platform** (see `docs/LOVABLE_MIGRATION_PLAN.md` for removal status): `@lovable.dev/cloud-auth-js` (1 import site: `integrations/lovable/index.ts`), `@lovable.dev/mcp-js` (9 import sites under `lib/mcp/`), `@lovable.dev/vite-tanstack-config` (devDep, 1 import site: `vite.config.ts`).

**UI/styling**: 24 `@radix-ui/react-*` packages (each imported by exactly one matching `components/ui/*.tsx` primitive), `tailwindcss` + `@tailwindcss/vite`, `tw-animate-css`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `framer-motion`, `sonner`, `react-markdown`, `recharts`, `embla-carousel-react`, `cmdk`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `vaul`.

**Forms/validation**: `react-hook-form`, `@hookform/resolvers`, `zod`.

**Dates**: `date-fns`.

**Dev tooling**: `eslint` + `typescript-eslint` + `@eslint/js` + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh` + `eslint-plugin-prettier` + `eslint-config-prettier`, `prettier`, `typescript`, `@vitejs/plugin-react`, `@types/*`.

Every external package above is imported at a small, identifiable number of internal boundary points (repositories for Supabase, `components/ui/*` for Radix, `features/*` for Zod, `lib/mcp/*` for the Lovable MCP SDK) — there is no case of an external dependency being imported diffusely across unrelated layers.

---

## 8. Areas with Excessive Coupling

Ranked by how many independent places would need to change together if the underlying thing changed:

1. **Table access for `mood_entries`, `journal_entries`, `thought_records`, `habits`/`habit_logs`, `exercise_progress`.** No repository exists for any of these. Each is queried directly from (a) its route component and (b) its MCP tool (where one exists), with column/table names duplicated in both places and no compiler-enforced link between them. A schema change here has the widest, least-contained blast radius in the codebase.
2. **The LLM request/response shape.** Duplicated across `ai/gateway.ts`, `memory/extractor.ts`, `services/graph/extractor.ts`, `services/profile/updater.ts` — 4 independent implementations of "POST to a chat-completions-shaped endpoint, parse `choices[0].message.content`, handle JSON-mode." Currently mid-inconsistent (see §5) because only one of the four was updated to a new provider.
3. **`@lovable.dev/mcp-js`.** 13 files (9 explicit imports + 4 auto-generated route files) depend on this single package's API surface; it's also the only external package with its own dedicated sub-tree (`lib/mcp/`) rather than being consumed at a single boundary file.
4. **`@lovable.dev/vite-tanstack-config`.** Sole definition of the entire Vite/build configuration — low file-count coupling (1 file) but total functional coupling (the whole app's build behavior is opaque without this package's internals).
5. **`@/integrations/supabase/client`.** 14 importers is not unusual for a Supabase client in a small app, but combined with point 1 above, it means most routes are coupled to Supabase's client API _and_ to raw table/column names simultaneously, with nothing between them.

---

## 9. Recommendations for Future Dependency Rules

(Documenting rules to apply going forward — not proposing changes to existing code.)

- **New tables should get a repository before any route or tool queries them.** The pattern already exists for `graph`/`interventions`/`prediction`/`profile`/`memory` — extending it to `mood_entries`/`journal_entries`/`thought_records`/`habits`/`exercise_progress` would close the gap described in §8.1, but that's a call for whoever picks up that work, not something this document is asking for.
- **All LLM calls should go through `src/ai/gateway.ts`'s exported functions (`chatText`, `chatJson`, `embed`)** — no new file should call an LLM/embeddings HTTP endpoint directly. This is already the rule for `features/coach` and `features/insights`; the three extractor files are the only current exceptions.
- **`routes/` should depend only on `features/*/functions.ts`, never on `integrations/supabase/client` directly**, for anything beyond reading the current auth session (which `__root.tsx`, `_authenticated/route.tsx`, and the auth pages legitimately need for session checks, not data queries).
- **`services/<domain>/repository.ts` is the only file per domain allowed to call `supabase.from(...)`/`supabase.rpc(...)`.** `service.ts`, `features/*/functions.ts`, and everything above them should be structurally incapable of naming a table.
- **The three shim layers (`src/services/*.ts` top-level, `src/repositories/*.ts`, `src/analytics/*.ts`, `src/types/*.ts`) should not gain new members.** New domains should export directly from `services/<domain>/service.ts` / `repository.ts` / `types.ts`; there is no evidence any external consumer still needs the shim import paths (confirmed zero internal consumers today).
- **No module outside `features/*/functions.ts` should import from `features/`.** `src/analytics/insights.ts`'s current re-export from `@/features/insights/functions` is the one existing exception to this rule (see §3) — new code should not add a second one.
- **`lib/mcp/` (or its eventual replacement) should call `services/<domain>/repository.ts` rather than building its own Supabase queries**, once repositories exist for the tables it touches — this would collapse the "two independent implementations per table" problem in §5/§8.1 into one.
- **Any new third-party SDK that needs its own sub-tree (like `@lovable.dev/mcp-js` today) should expose exactly one internal boundary file** other modules import from, mirroring how `integrations/supabase/client.ts` is the sole entry point for the Supabase SDK.
