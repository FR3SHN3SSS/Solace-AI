# Solace — AI Pipeline

> **Status (2026-12-01): reference snapshot, not live truth.** Written Aug-Sep 2026 and verified against code at that time, before most of the Lovable removal. Where this disagrees with the code, the code wins. Known stale areas: Lovable OAuth / MCP / error-reporting descriptions (removed or scheduled for removal), the Supabase project ref (now `tplejimvmqwiotvdvzvj`), and any claim that generated Supabase types are current (46 `as never` casts exist). Refresh a section only when a task changes that subsystem; see `docs/ARCHITECTURE.md` for the maintained current-state summary.

This document traces the AI pipeline as currently implemented: every entry point, every prompt, every provider call, and every place a response gets persisted. All claims below are grep/read-verified against the code, not inferred. Where the implementation is inconsistent (e.g. two AI providers active at once) or where a comment's intent doesn't match the code's actual behavior, that is stated explicitly rather than smoothed over. No redesign is proposed.

> **Current mixed-provider state**: `src/ai/gateway.ts` was migrated to call Google Gemini's native API directly (`GEMINI_API_KEY`, `generativelanguage.googleapis.com`) as part of an in-progress Lovable-removal effort (`docs/LOVABLE_MIGRATION_PLAN.md`). Three other AI call sites — `src/memory/extractor.ts`, `src/services/graph/extractor.ts`, `src/services/profile/updater.ts` — were **not** migrated and still call Lovable's AI Gateway directly (`LOVABLE_API_KEY`, `ai.gateway.lovable.dev`). This document calls out which provider each step actually uses.

---

## 1. Entry Points Into the AI System

| Entry point                                | File                                 | Triggered by                                                                                                                                               | Calls into AI                                                                                                                              |
| ------------------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `sendCoachMessage`                         | `src/features/coach/functions.ts`    | User sends a chat message on `/coach/$id`                                                                                                                  | `chatText` (reply), `embed` ×2 (retrieval query + new-memory storage), `extractMemoriesFromMessage`, `extractGraph`, `computeProfileDelta` |
| `getWeeklyInsights`                        | `src/features/insights/functions.ts` | User opens/regenerates `/insights`                                                                                                                         | `chatText` (weekly narrative) — conditionally, only if ≥3 activity items exist that week                                                   |
| `memoryService.remember` / `rememberBatch` | `src/memory/service.ts`              | Called by `extractAndStore` (from the coach flow) and by `createMemory`/`updateMemory` server fns (`src/features/memory/functions.ts`, manual memory CRUD) | `embed` (via `embedText`)                                                                                                                  |
| `memoryService.retrieve`                   | `src/memory/service.ts`              | Called by `retrieveMemoriesForPrompt` (coach flow only)                                                                                                    | `embed`                                                                                                                                    |

No other route or server function in the app calls into the AI layer — journaling, mood tracking, habit tracking, and goal capture are pure CRUD with zero AI involvement (confirmed in `docs/DATA_FLOW.md`).

```mermaid
flowchart LR
    A[User sends coach message] --> B[sendCoachMessage]
    C[User opens /insights] --> D[getWeeklyInsights]
    E[Manual memory create/update] --> F[memoryService.remember]
    B --> G[ai/gateway.ts: chatText, embed]
    B --> H[memory/extractor.ts: extractMemoriesFromMessage]
    B --> I[services/graph/extractor.ts: extractGraph]
    B --> J[services/profile/updater.ts: computeProfileDelta]
    D --> G
    F --> G
```

---

## 2. Prompt Generation Process

Four distinct system prompts exist, each a static template with light interpolation — none are built from a template engine, all are plain TS string constants:

- **`CBT_SYSTEM_PROMPT`** (`src/ai/prompts/cbt.ts`) — the coach's persona and behavioral rules (empathetic CBT companion, 3-part response structure, crisis-safety instructions). Used only in `sendCoachMessage`, with a tone suffix appended: `CBT_SYSTEM_PROMPT + "\nTone preference: " + data.tone + "."` if the user set a tone in Settings.
- **Memory-extraction `SYSTEM`** (`src/memory/extractor.ts`) — instructs the model to return `{"memories":[{"category","content","importance"}]}`, defines the 7 memory categories and their meaning, caps output at 5 memories.
- **Graph-extraction `SYSTEM`** (`src/services/graph/extractor.ts`) — instructs the model to return `{"nodes":[...],"edges":[...]}` matching the 6 node types / 7 edge relations, with labeling rules (1–5 words, lowercase).
- **Profile-updater `SYSTEM`** (`src/services/profile/updater.ts`) — instructs the model to return a `{add, remove, summary}` delta against the 7 profile dimensions, given the current profile JSON as context.
- **Weekly-insights `system`** (inline `const system = ...` inside `src/features/insights/functions.ts`, not extracted to `ai/prompts/`) — instructs the model to return `{"wins","reflect","focus","goal"}` from a week's aggregated data.

None of these prompts are stored in the database or configurable at runtime — every one is a hardcoded string, so "prompt generation" is really **prompt selection + string concatenation with dynamic context blocks** (see §3), not templating.

---

## 3. Context Construction

Context is assembled differently per entry point — there is no shared "build context" utility; each caller assembles its own `ChatMessage[]` array by hand.

### Coach (`sendCoachMessage`)

Built as an ordered array pushed onto sequentially:

1. `{ role: "system", content: CBT_SYSTEM_PROMPT + tonePrefix }`
2. `{ role: "system", content: profileBlock }` — only if `profileService.buildSystemBlock` returned non-null (§4).
3. `{ role: "system", content: memoryBlock }` — only if `retrieveMemoriesForPrompt` returned a non-null block (§4).
4. The last 40 `ai_messages` rows for the conversation, mapped `{ role, content }` in chronological order (fetched once at the top of the handler via `.limit(40)`).
5. `{ role: "user", content: data.content }` — the new message.
6. `{ role: "system", content: CRISIS_SYSTEM_NOTE }` — appended last, only if `detectCrisis()` matched.

### Weekly Insights (`getWeeklyInsights`)

No system-block layering — a single `system` message plus one `user` message whose content is `` `Here is my data:\n${JSON.stringify(summary)}\n\nReturn only the JSON.` ``, where `summary` is a hand-built object: `{ period, moodEntries (≤20, truncated notes to 200 chars), journalTitles (≤10), recentThoughts (≤8, each field truncated to 160 chars), exercisesCompleted, topEmotions }`.

### Extractors (memory / graph / profile)

Each extractor builds exactly 2 messages: `{ role: "system", content: SYSTEM }` and one `user` message combining an optional "recent conversation" context block (last 4–6 prior turns, joined with `\n`) with the current user message (memory/graph extractors) or the current profile JSON + latest message (profile updater).

```mermaid
flowchart TD
    subgraph Coach context assembly
        S1[CBT_SYSTEM_PROMPT + tone] --> M
        S2["profileService.buildSystemBlock() → profile system block (optional)"] --> M
        S3["retrieveMemoriesForPrompt() → memory system block (optional)"] --> M
        S4[Last 40 ai_messages, chronological] --> M
        S5[New user message] --> M
        S6["CRISIS_SYSTEM_NOTE (only if detectCrisis matched)"] --> M
        M[ChatMessage array] --> CT["chatText(messages, {temperature: 0.7})"]
    end
```

---

## 4. Memory Retrieval

**File**: `src/memory/retrieval.ts`, function `retrieveMemoriesForPrompt`. Called only from `sendCoachMessage`, before the reply is generated.

Steps:

1. Build a retrieval **query string**: `contextTail` = the last 4 prior messages' `content`, joined with `\n`, then `${contextTail}\n${latestUserMessage}`.trim().
2. Call `memoryService.retrieve(db, userId, query, { limit: 16, minSimilarity: 0.22 })` — note the requested limit is `(opts.limit ?? 8) * 2 = 16`, i.e. it over-fetches by 2× before reranking.
3. **Rerank** the raw matches client-side (in TS, not SQL): `score = similarity * (0.6 + 0.1 * importance)`, sorted descending, sliced to the final `limit` (8 by default).
4. Group the reranked memories by `category`, format each as a bulleted list under a human-readable category label (`CATEGORY_LABEL` map, e.g. `trigger` → "Trigger").
5. Wrap in an instructional preamble: _"Relevant long-term memory about this user (retrieved from prior sessions). Use it to personalize your response, but do not recite it verbatim or reveal the list. If a memory seems outdated or contradicted by the current message, trust the current message."_
6. Return `{ memories, systemBlock }`; `sendCoachMessage` only uses `systemBlock`, and only pushes it onto the message array if non-null.

The profile side of context (`profileService.buildSystemBlock`, `src/services/profile/service.ts`) is a related but separate mechanism: it does **not** do any embedding/similarity search — it reads the single `user_profile_insights` row for the user and formats up to 6 traits per dimension (7 dimensions) into a flat text block, prefixed by the evolving `summary` field if present.

```mermaid
sequenceDiagram
    participant FN as sendCoachMessage
    participant Ret as memory/retrieval.ts
    participant Svc as memoryService.retrieve
    participant Repo as memoryRepository.match
    participant DB as Supabase (match_memories RPC)

    FN->>Ret: retrieveMemoriesForPrompt(db, userId, content, history, {limit:8})
    Ret->>Ret: query = last4(history) + latestMessage
    Ret->>Svc: retrieve(db, userId, query, {limit:16, minSimilarity:0.22})
    Svc->>Repo: match(db, userId, embedding, {...})
    Repo->>DB: rpc match_memories(p_user_id, query_embedding, match_count=16, min_similarity=0.22)
    DB-->>Repo: up to 16 rows w/ similarity
    Repo-->>Svc: MemoryMatch[]
    Svc->>Repo: touchUsed(db, userId, ids) [fire-and-forget .catch]
    Svc-->>Ret: MemoryMatch[]
    Ret->>Ret: rerank by similarity*(0.6+0.1*importance), slice to 8
    Ret->>Ret: group by category, format system block
    Ret-->>FN: { memories, systemBlock }
```

---

## 5. Embedding Usage

**File**: `src/ai/gateway.ts`, function `embed(input, model = DEFAULT_EMBED_MODEL)`. Re-exported as `embedText` from `src/memory/embeddings.ts` for backward compatibility.

Current implementation (Gemini): trims and truncates `input` to 6000 chars, `POST`s `{ content: { parts: [{ text }] } }` to `.../models/gemini-embedding-2:embedContent` with header `x-goog-api-key`, reads `embedding.values` from the response. Returns `null` (never throws) if the API key is missing, the input is empty after trimming, or the HTTP response is not `ok`.

**Call sites**, both inside `src/memory/service.ts`:

1. **`memoryService.remember`** — embeds `input.content` (the new memory's text) _before_ insertion, so it can both (a) be stored on the row and (b) be used for a dedup check (§9).
2. **`memoryService.retrieve`** — embeds the retrieval query string (§4) to run the similarity search.

`embed()` is model-agnostic in its signature (`model` param defaults to `DEFAULT_EMBED_MODEL = "google/gemini-embedding-2"`), but every call site in the codebase uses the default — no caller currently passes an override.

There is a latent dimensionality note worth documenting precisely: the `memories.embedding` column is `vector(3072)` (set in the original schema migration for a 3072-dim embedding model), and `gemini-embedding-2` is the model both before and after the Gemini migration (only the _transport_ changed, not the model name) — so no dimension mismatch was introduced by the migration.

---

## 6. Vector Search

**Where**: entirely inside Postgres, via a `SECURITY INVOKER` SQL function — no vector math happens in application code.

**Schema** (`supabase/migrations/20260716193926_...sql`):

- `memories.embedding` is `vector(3072)`.
- Index: `CREATE INDEX memories_embedding_idx ON memories USING hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops);` — an HNSW approximate-nearest-neighbor index, built on a `halfvec` (half-precision) cast of the full vector for space/speed, using cosine distance.
- **`match_memories(p_user_id, query_embedding, match_count, min_similarity, filter_categories)`** — the search function. Computes `similarity = 1 - (embedding::halfvec <=> query_embedding::halfvec)` (cosine distance→similarity), filters to `user_id = p_user_id AND archived = false AND embedding IS NOT NULL AND similarity >= min_similarity` (and category, if given), orders by distance ascending, `LIMIT match_count`.
- **`touch_memories_used(p_user_id, p_ids[])`** — a separate, non-search RPC that bumps `use_count` and sets `last_used_at = now()` for the returned matches, called after every retrieval (fire-and-forget).

**Application-side wiring**: `src/memory/repository.ts`'s `match()` and `findSimilarByContent()` both call the same `match_memories` RPC (different thresholds — see §9 for the dedup use), serializing the JS `number[]` embedding into a pgvector text literal (`toVectorLiteral`: `` `[${vec.join(",")}]` ``) before passing it as `query_embedding`.

Vector search exists **only** for the `memories` table. The emotional-knowledge-graph tables (`eg_nodes`/`eg_edges`) have no embedding column and are queried by exact/aggregate SQL (`eg_top_nodes`, `eg_avg_recovery` RPCs), not similarity search.

```mermaid
sequenceDiagram
    participant App as memory/repository.ts
    participant PG as Postgres (match_memories RPC)
    participant Idx as HNSW index (halfvec cosine)

    App->>App: toVectorLiteral(embedding) → "[v1,v2,...]"
    App->>PG: rpc match_memories(p_user_id, query_embedding, match_count, min_similarity, filter_categories)
    PG->>Idx: ORDER BY embedding::halfvec <=> query_embedding::halfvec
    Idx-->>PG: nearest neighbors within min_similarity, RLS-scoped to user_id
    PG-->>App: rows { id, category, content, summary, importance, metadata, similarity }
```

---

## 7. API Calls to AI Providers

Two providers are active simultaneously in the current implementation:

### Provider A — Google Gemini (via `src/ai/gateway.ts`, migrated)

- **Chat**: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`. Body: `{ contents: [...], systemInstruction?, generationConfig?: { temperature?, responseMimeType? } }`. `model` defaults to `gemini-2.5-flash` (after stripping the `"google/"` display prefix).
- **Embeddings**: `POST .../models/{model}:embedContent`, same auth header. Body: `{ content: { parts: [{ text }] } }`. `model` defaults to `gemini-embedding-2`.
- **Callers**: `chatText` — `features/coach/functions.ts`, `features/insights/functions.ts`. `embed` — `memory/service.ts` (both call sites in §5).
- **Env var**: `GEMINI_API_KEY`.

### Provider B — Lovable AI Gateway (legacy, unmigrated)

- **Chat only**, OpenAI-compatible shape: `POST https://ai.gateway.lovable.dev/v1/chat/completions`, header `Authorization: Bearer <LOVABLE_API_KEY>`. Body: `{ model: "google/gemini-2.5-flash", temperature, response_format: {type:"json_object"}, messages: [...] }`.
- **Callers, each with its own independent `fetch` call** (not shared code): `extractMemoriesFromMessage` (`src/memory/extractor.ts`), `extractGraph` (`src/services/graph/extractor.ts`), `computeProfileDelta` (`src/services/profile/updater.ts`).
- **Env var**: `LOVABLE_API_KEY` — not present in the committed `.env` (must be sourced from wherever Lovable's hosting layer injects it; see `docs/LOVABLE_MIGRATION_PLAN.md`).
- Interesting detail: all three still specify `model: "google/gemini-2.5-flash"` in their request body — the _model_ is identical to what `ai/gateway.ts` targets, only the _transport/provider endpoint_ differs (Lovable's proxy vs. Gemini's own API), which is precisely why this is described as a provider inconsistency rather than a different model choice.

```mermaid
flowchart TB
    subgraph "Provider A — Gemini (migrated)"
        G1[chatText / embed] --> G2["generativelanguage.googleapis.com<br/>x-goog-api-key: GEMINI_API_KEY"]
    end
    subgraph "Provider B — Lovable Gateway (not migrated)"
        L1[extractMemoriesFromMessage] --> L2["ai.gateway.lovable.dev<br/>Authorization: Bearer LOVABLE_API_KEY"]
        L3[extractGraph] --> L2
        L4[computeProfileDelta] --> L2
    end
    Coach[sendCoachMessage] --> G1
    Coach --> L1
    Coach --> L3
    Coach --> L4
    Insights[getWeeklyInsights] --> G1
```

---

## 8. Response Processing

**Gemini path** (`ai/gateway.ts`):

- `chatText`: throws `friendlyError(status, text)` if `!res.ok`; otherwise parses `candidates[0].content.parts[]`, joins each part's `.text` into one string via `extractText()`.
- `chatJson<T>`: wrapped in a `try/catch` that swallows everything to `null`. On success, calls `extractText()`, strips any ` ```json `/` ``` ` code-fence markers with a regex, `trim()`s, then `JSON.parse()`s. If parsing throws, the `catch` returns `null` (not the parse error).

**Lovable-gateway path** (each extractor independently): reads `json.choices[0].message.content` (OpenAI shape, not Gemini's `candidates` shape — confirms these two paths are genuinely parsing two different response formats), then each extractor runs its own `coerce()`/validation function before accepting the LLM's output:

- **Memory** `coerce()` (`memory/extractor.ts`): drops entries with an unrecognized `category`, drops `content` shorter than 4 or longer than 400 chars, clamps `importance` to `[1,5]` via `Math.round`, truncates the list to 5.
- **Graph** `coerce()` (`services/graph/extractor.ts`): drops nodes missing `ref`/`label` or with an unrecognized `type`, clamps `intensity` to `[1,10]` and `valence` to `[-5,5]`; drops edges referencing an unknown node ref, a self-loop (`sourceRef === targetRef`), or an unrecognized `relation`, clamps `weight` to `[0,1]` and `recovery_minutes` to a non-negative integer.
- **Profile** `coerceDelta`/`coerceTraits` (`services/profile/updater.ts`): trims/length-caps trait `label` (≤80 chars) and `note` (≤240 chars), clamps `score` to `[0,1]`, caps each dimension's `add` list at 6 traits, caps `summary` at 500 chars.

**Weekly Insights** (`features/insights/functions.ts`): strips code fences the same way as `chatJson`, `try/catch`-parses into `{ wins?, reflect?, focus?, goal? }`, defaulting every field to an empty array/string on parse failure rather than failing the whole request.

None of the four "structured JSON" consumers (memory, graph, profile, insights) use a schema-validation library (no Zod parse on the LLM's output) — validation is entirely hand-written per-field clamping/filtering in each `coerce`-style function.

---

## 9. Memory Persistence

**File**: `src/memory/service.ts` (`remember`), `src/memory/repository.ts` (`insert`/`update`).

1. `memoryService.remember(db, userId, input)` first calls `embedText(input.content)` (§5).
2. **Dedup check**: if an embedding was produced, calls `memoryRepository.findSimilarByContent(db, userId, embedding, 0.92)` — the _same_ `match_memories` RPC as retrieval (§6), but with `min_similarity = 0.92` and `match_count = 3`, i.e. "near-duplicate" rather than "topically relevant."
3. If a near-duplicate exists (`similar[0]`), the new content is **discarded** and the existing row is updated instead: `importance = max(existing.importance, input.importance ?? 3)` — the memory's _content_ is never overwritten by a near-duplicate, only its importance can increase.
4. Otherwise, `memoryRepository.insert()` writes a new row: `category`, `content`, `summary`, `importance` (default 3), `source` (default `"coach"`), `source_ref`, `metadata`, and `embedding` serialized via `toVectorLiteral()` (or `null` if embedding failed).
5. `memoryService.extractAndStore` (the coach-flow entry point) calls `rememberBatch`, which loops `remember()` per extracted item, catching and discarding any per-item failure so one bad memory doesn't block the rest.

**Related persistence in the same coach turn** (not to `memories`, but part of the same "AI writes back to storage" pattern):

- **Graph**: `graphService.extractAndStore` → `graphRepository.persistExtraction` — inserts each extracted node (`insertNode`, mapping the LLM's local `ref` string to a generated DB UUID in a `Map`), then each edge (`insertEdge`, resolving `sourceRef`/`targetRef` through that same map; silently skips an edge if either endpoint failed to insert or if source===target).
- **Profile**: `profileService.evolve` → `computeProfileDelta` → `applyDelta` (pure in-memory merge: removes labels named in `delta.remove`, upserts labels in `delta.add` keyed by lowercased label taking the max `score`, caps each dimension at 15 traits) → `profileRepository.save` (a single `UPSERT ... ON CONFLICT (user_id)`, incrementing `version` and `update_count`).

```mermaid
sequenceDiagram
    participant Svc as memoryService.remember
    participant GW as ai/gateway.ts (Gemini)
    participant Repo as memoryRepository
    participant DB as Supabase (memories table)

    Svc->>GW: embed(input.content)
    GW-->>Svc: number[] | null
    alt embedding produced
        Svc->>Repo: findSimilarByContent(db, userId, embedding, 0.92)
        Repo->>DB: rpc match_memories(min_similarity=0.92, match_count=3)
        DB-->>Repo: 0-3 near-duplicate rows
    end
    alt near-duplicate found
        Svc->>Repo: update(id, {importance: max(existing, input)})
        Repo->>DB: UPDATE memories SET importance=...
    else no duplicate
        Svc->>Repo: insert(userId, input, embedding)
        Repo->>DB: INSERT memories (..., embedding=toVectorLiteral(embedding))
    end
```

---

## 10. Recommendation Generation

**There is no AI-generated recommendation flow in the current implementation.** The only "recommendation"-shaped feature is `interventionService.analytics().topRecommendations` (`src/services/interventions/service.ts`), which is a **deterministic, non-AI ranking**: it calls the `intervention_effectiveness` SQL RPC (pure aggregation over `intervention_logs` — average effectiveness score, mood/stress/energy deltas, recovery minutes, combined into a `rank_score`) and takes the top 5 rows. No LLM is involved in producing or explaining these rankings.

Furthermore — as documented in `docs/DATA_FLOW.md` §8 — **no route in the app currently calls this at all**: `getInterventionAnalytics` (`src/features/interventions/functions.ts`) has no UI consumer, and nothing in `sendCoachMessage` queries `interventionService`, so the coach's replies are never informed by intervention-effectiveness data even though the machinery to compute it exists.

---

## 11. Analytics Updates

Two things are relevant here, and only one involves AI:

- **Weekly Insights** (`getWeeklyInsights`, §3/§7) is the one analytics surface that both is AI-driven and is reachable from the UI. It recomputes on every call (no caching beyond TanStack Query's 30-minute client-side `staleTime`) — there is no persisted "insights" table; the LLM's `{wins, reflect, focus, goal}` output is never written back to the database, only returned to the client for that request.
- **Prediction analytics** (`predictionService.compute`/`computeAndPersist`, `src/services/prediction/service.ts`) and **graph analytics** (`graphService.analytics`) are **pure SQL aggregation — no AI call of any kind**. `computeAndPersist` does write results to the `prediction_snapshots` table (one row per pattern type, via `predictionRepository.saveSnapshot`), which is the only analytics-related table any pipeline in this app actually writes to on an ongoing basis. As documented in `docs/DATA_FLOW.md` §9b, **no route currently calls this pipeline either** — it is fully implemented and would run correctly if invoked, but nothing in the UI triggers `computePredictions`.
- The graph analytics' _inputs_ (`eg_nodes`/`eg_edges`) are AI-derived (via `extractGraph` in the coach flow, §9), even though the analytics computation reading them back out is not.

---

## 12. Error Handling

Error handling differs meaningfully by call site — there is no single error-handling policy applied uniformly across the AI pipeline:

| Call site                                                                       | On HTTP failure                                                                     | On parse failure                                          | Propagates to caller as                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `chatText` (Gemini)                                                             | Throws `AiGatewayError` via `friendlyError(status, text)`                           | N/A (no JSON parsing)                                     | A thrown error — bubbles up through `sendCoachMessage`/`getWeeklyInsights` to the server-fn boundary, then to the client's `useMutation`/`useQuery` `onError`/`isError`                                                  |
| `chatJson` (Gemini)                                                             | Returns `null` (no throw)                                                           | Returns `null` (catch-all swallow)                        | Silent — callers (`getWeeklyInsights`'s inline `JSON.parse` is separate from `chatJson`; see below) must handle `null` explicitly                                                                                        |
| `embed` (Gemini)                                                                | Returns `null`                                                                      | N/A                                                       | Silent — `memoryService` treats a `null` embedding as "skip the dedup check, insert without a vector" (for `remember`) or "return no results" (for `retrieve`, which returns `[]` immediately if `embed` returns `null`) |
| `extractMemoriesFromMessage` / `extractGraph` / `computeProfileDelta` (Lovable) | Returns `[]` / `{nodes:[],edges:[]}` / `{}` (checked via `if (!res.ok) return ...`) | Same empty-default return, via an outer `try/catch`       | Silent — no exception ever leaves these functions                                                                                                                                                                        |
| `getWeeklyInsights`'s own `chatText` call                                       | Not caught locally — a thrown `AiGatewayError` propagates up                        | Local `try { JSON.parse(cleaned) } catch { parsed = {} }` | The HTTP error case is **not defensively handled inside the handler** — it relies on the server-fn/query-layer default to surface it as `isError` in the UI                                                              |
| `sendCoachMessage`'s memory-retrieval step                                      | `retrieveMemoriesForPrompt(...).catch(() => ({ systemBlock: null }))`               | —                                                         | Silent — coach proceeds without memory context                                                                                                                                                                           |
| `sendCoachMessage`'s profile-block step                                         | `profileService.buildSystemBlock(...).catch(() => null)`                            | —                                                         | Silent — coach proceeds without profile context                                                                                                                                                                          |
| `sendCoachMessage`'s background extraction (memory/graph/profile writes)        | Each wrapped individually: `.catch(() => undefined)`                                | —                                                         | Silent — a failed extraction never surfaces anywhere, not even a log line                                                                                                                                                |

**Notable gap**: nowhere in the AI pipeline is there a `console.error`/logging call on a caught AI failure — every non-throwing failure path (the `chatJson`/`embed`/extractor `null`/empty returns, and every `.catch(() => undefined)`/`.catch(() => null)` in `sendCoachMessage`) discards the error object entirely, so a systematically-failing extractor (e.g. a bad `LOVABLE_API_KEY`) would produce no visible signal anywhere — not in the UI, not in server logs — beyond memories/graph-nodes/profile-updates simply never accumulating.

---

## 13. Retry Logic

**None exists anywhere in the AI pipeline.** Every provider call — `chatText`, `chatJson`, `embed` in `ai/gateway.ts`, and the three independent `fetch` calls in the extractors — is a single `fetch` attempt with no retry wrapper, no exponential backoff, no circuit breaker, and no timeout configured on the `fetch` call itself (relying entirely on the platform/runtime's default HTTP timeout, whatever that is in the deployed environment). A transient `429`/`5xx` from either provider is treated exactly the same as a permanent failure: `chatText` throws once, everything else returns its empty/null default once.

---

## 14. Performance Considerations

- **The coach turn's critical path is longer than the code comment suggests.** `sendCoachMessage` (`src/features/coach/functions.ts`) contains the comment _"Extract memories + emotional-graph fragment from the user's message (best-effort, non-blocking of the returned result)"_ directly above `await Promise.all([...])` (lines 136–153) — but the code **does `await` that `Promise.all` before `return`ing** the response to the client. "Non-blocking" describes only the _error-handling_ behavior (`.catch(() => undefined)` means a failure doesn't break the response), not _latency_ — the HTTP response to the user's chat message is held open until all three background LLM calls (memory extraction, graph extraction, profile update) complete or fail, in addition to the primary reply generation. A full non-crisis turn therefore involves, in sequence: 1 history read → 2 inserts/updates → 2 parallel context-building calls (memory retrieval's own embed+RPC, profile read) → 1 primary `chatText` call → 1 insert → 3 parallel LLM calls (memory/graph/profile) — up to **4 sequential LLM round-trips** before the client sees a response, even though 3 of those 4 don't affect what's shown.
- **Retrieval over-fetches by 2× before reranking.** `retrieveMemoriesForPrompt` requests `limit * 2` (16) rows from `match_memories` to rerank down to 8 client-side (§4) — a deliberate quality/latency tradeoff (better top-8 selection at the cost of transferring/scoring twice as many rows), not a bug, but worth noting as a cost multiplier on every coach turn.
- **No caching layer anywhere in the AI pipeline.** Weekly Insights recomputes its full aggregation + LLM call on every `staleTime`-expired fetch or manual "Regenerate" click; there is no persistence of its output, and prediction snapshots (`prediction_snapshots`, §11) are the only case of any AI/analytics result being cached at all — and that pipeline isn't reachable from the UI in the first place, so it provides no runtime benefit today.
- **Coach history is unbounded per fetch up to a flat cap.** The `.limit(40)` on `ai_messages` grows every subsequent request's `chatText` payload size linearly with conversation length until it hits that cap, then truncates the oldest turns with no summarization — long-running conversations pay a steadily larger token cost per turn until the cap engages.
- **Two providers means two sets of latency/rate-limit characteristics in the same request.** Because 4 LLM calls happen per coach turn across 2 different providers/endpoints (Gemini direct vs. Lovable's proxy), the overall turn latency is bounded by whichever provider is slower or rate-limited at that moment — a `429` from either provider degrades the user-facing response differently (`chatText`'s `429` becomes a thrown, user-visible error via `friendlyError`; the extractors' `429`s are silently swallowed and just produce fewer memories/graph nodes).
- **Embedding calls are not batched.** Each `embed()` call embeds exactly one string (the retrieval query, or one memory's content at a time inside `rememberBatch`'s per-item loop) — extracting 5 memories from one message means up to 5 sequential embed calls inside the `rememberBatch` loop (each `remember()` call is awaited in sequence, not `Promise.all`'d), rather than one batched embedding request.
