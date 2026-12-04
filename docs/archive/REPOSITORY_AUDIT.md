# Solace: Remove Lovable, Self-Host — Updated Repository Audit + Migration Plan

> **Status (2026-12-04): ARCHIVED. History only.** This was the Lovable-removal spec; the work merged to `main` on 2026-12-04 (`fff2ae2`, `4716195`). Its decisions table cites the old Supabase ref `lkwvsqkgaoxchalhctci` (historical). The live ref is `tplejimvmqwiotvdvzvj` (see `supabase/config.toml`).

## Context

Solace currently runs on Lovable's platform: Lovable owns the build tooling (`@lovable.dev/vite-tanstack-config`), the Google OAuth broker (`@lovable.dev/cloud-auth-js`), the MCP server SDK (`@lovable.dev/mcp-js`), the AI request proxy (Lovable AI Gateway, forwarding to Gemini), and the in-browser error telemetry hook (`window.__lovableEvents`). The goal is to self-host this app outside of Lovable entirely, which means every Lovable-owned package, config wrapper, and generated file needs to be replaced with a plain, portable equivalent — while **keeping Supabase Cloud as the backend**, since Supabase is an independent SaaS, not a Lovable product, and migrating away from it isn't part of this ask.

This supersedes the earlier general-purpose Repository Audit: the categories below are reorganized around "what does self-hosting require," not general code quality. Items from the original audit that are unrelated to Lovable are carried forward unchanged; anything Lovable-owned has moved into REMOVE/REFACTOR with concrete replacement steps.

### Decisions locked in

| Area                   | Decision                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Backend/DB             | **Keep Supabase Cloud** as-is (existing project `lkwvsqkgaoxchalhctci`, RLS, pgvector). No data migration.                                       |
| AI provider            | **Call Google Gemini directly** (same models: `gemini-2.5-flash` chat, `gemini-embedding-2` embed) — replaces Lovable's proxy, not the models.   |
| Gateway implementation | **Hand-rolled `fetch`** in `ai/gateway.ts` (not the Vercel AI SDK). Remove the unused `ai` / `@ai-sdk/react` / `@ai-sdk/openai-compatible` deps. |
| Social login           | **Supabase native OAuth** (`supabase.auth.signInWithOAuth`) replaces `@lovable.dev/cloud-auth-js`.                                               |
| MCP server             | **Drop entirely** — no external MCP client in active use; removes a whole OAuth-resource-server surface.                                         |
| Error reporting        | **Console-only for now** — delete the Lovable hook, no replacement service. Can add Sentry later without re-touching this migration.             |
| Deployment target      | **Not decided yet** — flagged as a non-blocking follow-up (see UNKNOWN). No source changes in this plan depend on it.                            |

---

## Updated Repository Audit

### KEEP

- **Supabase Cloud as backend.** Independent SaaS, not Lovable-owned. All RLS policies, migrations, pgvector/HNSW setup, and the seven-table schema stay untouched.
- **TanStack Start + React 19 + Vite architecture.** Framework choice is orthogonal to Lovable; only the Lovable _wrapper_ around Vite config goes (see REFACTOR).
- **Repository / service / feature-function layering**, the memory retrieval pipeline, the emotional knowledge graph, the evolving user profile, the prediction service, the CBT system prompt, crisis detection, shadcn/ui components, `BreathingPlayer` — none of this touches Lovable and all carries forward as-is (per the original audit's KEEP section).
- **`requireSupabaseAuth` / `attachSupabaseAuth` middleware.** Plain Supabase JWT validation, no Lovable dependency. Keep as the auth backbone; only the _sign-in_ path (Google OAuth broker) changes, not this server-side verification.
- **`src/integrations/supabase/{client.ts, client.server.ts, auth-middleware.ts}` core logic.** These files have a "Do not edit — automatically generated" banner and one Lovable-flavored error string, but the actual code is plain Supabase client setup. Keep the logic; only reword the error string (see REFACTOR).
- **`ai/gateway.ts`'s public API surface** (`chatText`, `chatJson`, `embed`, `ChatMessage`, `ChatOptions`, `AiGatewayError`). Confirmed (via exploration) that only these are imported elsewhere — `chatText` by `features/coach` and `features/insights`; `embed` by `memory/service.ts` via the `embedText` re-export. Keep these signatures stable through the rewrite so no call site outside `gateway.ts` needs to change.

### REFACTOR

**Lovable-removal items (new):**

- **`src/ai/gateway.ts` — rewrite transport to call Gemini's native REST API directly**, keeping `chatText`/`chatJson`/`embed` signatures stable.
  - Chat: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key: <GEMINI_API_KEY>`. Body uses `contents[]` (roles `user`/`model` only) + top-level `systemInstruction`. Adapter must pull `role: "system"` messages out of the incoming `ChatMessage[]`, join them into `systemInstruction.parts[0].text`, and map `assistant → model` for the rest.
  - Embeddings: `POST .../models/{model}:embedContent`, body `{ content: { parts: [{ text }] } }`, response `embedding.values`.
  - JSON mode: `response_format: "json_object"` → `generationConfig.responseMimeType: "application/json"`.
  - Model IDs: keep `DEFAULT_CHAT_MODEL = "google/gemini-2.5-flash"` / `DEFAULT_EMBED_MODEL = "google/gemini-embedding-2"` as external constants (no caller changes); strip the `"google/"` prefix internally before building the URL path.
  - Error mapping: replace Lovable's 429/402 credit-based `friendlyError` with Gemini's 429 (rate limit) / 403 (quota/permission) handling.
  - `chatCompletion` (currently exported, unused elsewhere) can become a private internal helper.
- **Consolidate the 3 duplicated AI fetchers onto the shared gateway.** `src/memory/extractor.ts`, `src/services/graph/extractor.ts`, and `src/services/profile/updater.ts` each hand-roll their own `fetch` to the Lovable URL with their own `LOVABLE_API_KEY` check instead of calling `ai/gateway.ts`. While migrating to Gemini, route all three through `chatJson<T>()` from `@/ai/gateway` — removes the duplication _and_ the Lovable coupling in one pass.
- **`src/routes/auth.tsx` — `handleGoogle()` — swap to Supabase native OAuth.** Replace `lovable.auth.signInWithOAuth("google", { redirect_uri })` with `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: ... } })`. Note the behavioral difference: Supabase's call always redirects (no synchronous `redirected`/`tokens` branch like the Lovable wrapper returned), so the old `res.redirected` / `goNext()` branching in `handleGoogle` simplifies — the existing `useEffect` that calls `goNext()` on session-detected-after-redirect already covers the return trip.
- **`vite.config.ts` — replace the Lovable wrapper with a plain TanStack Start Vite config.** Current file imports `defineConfig` from `@lovable.dev/vite-tanstack-config` and `mcpPlugin` from `@lovable.dev/mcp-js`. Rewrite using the plugins already present as direct deps: `@tanstack/react-start/plugin/vite`'s `tanstackStart`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `vite-tsconfig-paths` — preserving `tanstackStart({ server: { entry: "server" } })` exactly, since `server.ts`'s custom error-handling wrapper depends on being the real entry point. **Verify plugin ordering/options against installed `node_modules`** once dependencies are installed locally — the Lovable wrapper may set options not visible from `package.json` alone (build target, SSR externals, etc.); confirm dev server + build behavior matches before/after.
- **`src/routes/__root.tsx` — swap error reporting call site.** Replace `import { reportLovableError } from "../lib/lovable-error-reporting"` and its call in the root `ErrorComponent` with a plain `console.error(error)`.
- **`src/integrations/supabase/{client.ts, client.server.ts, auth-middleware.ts}` — reword one error string each.** `"...Connect Supabase in Lovable Cloud."` → something like `"...Set SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY in your environment."` No functional change.
- **`.env` — add `GEMINI_API_KEY`, drop any `LOVABLE_API_KEY` reference.** Current `.env` has no `LOVABLE_API_KEY` (it must have been injected by Lovable's hosting layer outside the repo) — add the new key here, keep `SUPABASE_*`/`VITE_SUPABASE_*` unchanged.
- **`bunfig.toml` — trim `minimumReleaseAgeExcludes`.** Once all six listed `@lovable.dev/*` names are gone from the dependency tree, delete the array (or the whole allowlist line).

**Carried forward from the original audit (unrelated to Lovable, still valid):**

- Regenerate `integrations/supabase/types.ts` to remove the `as never` casts in repositories.
- Fix "Delete all my data" in `settings.tsx` to cover all 14 user-scoped tables + the profile row.
- Strengthen crisis detection beyond keyword matching.
- Cap/summarize coach history instead of a flat `.limit(40)`.
- Paginate `exportData` in Settings.
- Wire up or remove the unused `streak`/`last_check_in` columns.
- Add structured logging around best-effort memory/graph/profile extraction failures.

### REMOVE

**Packages** (`package.json` / `bunfig.toml`):

- `@lovable.dev/cloud-auth-js` — dependency, once `auth.tsx` no longer imports it.
- `@lovable.dev/mcp-js` — dependency, once all MCP files below are deleted.
- `@lovable.dev/vite-tanstack-config` — devDependency, once `vite.config.ts` is rewritten.
- `ai`, `@ai-sdk/react`, `@ai-sdk/openai-compatible` — confirmed unused anywhere in `src/`; per the locked-in decision to hand-roll the Gemini client, these are dead weight.

**Files/directories — MCP (dropped entirely):**

- `src/lib/mcp/` (whole directory: `index.ts`, `supabase-for-user.ts`, `tools/*.ts` — 7 tool files)
- `src/routes/mcp.ts`
- `src/routes/[.mcp]/` (whole directory: `list-tools.ts`, `invoke-tool/$tool.ts`)
- `src/routes/[.well-known]/oauth-protected-resource.ts` (and the directory, once empty)
- `src/routes/[.]lovable.oauth.consent.tsx` — existed only to approve/deny OAuth requests from MCP clients; no OAuth clients remain once MCP is gone.

**Files — Auth:**

- `src/integrations/lovable/index.ts` and the now-empty `src/integrations/lovable/` directory — its only job was bridging Lovable OAuth tokens into `supabase.auth.setSession`; superseded by calling Supabase directly.

**Files — Error reporting:**

- `src/lib/lovable-error-reporting.ts` — the `window.__lovableEvents` hook has no host to call once off Lovable.

**Files/directories — Docs/misc:**

- `.lovable/` — whole directory (`project.json`, `plan.md`, `mcp/manifest.json`). Pure Lovable-platform bookkeeping; nothing in `src/` reads it.
- `AGENTS.md` — the `<!-- LOVABLE:BEGIN/END -->` block specifically (leave the rest of the file if it has other content worth keeping).

**Carried forward from the original audit (unrelated to Lovable, still valid):**

- Committed `.env` — rotate the Supabase publishable key and stop tracking the file (or move to `.env.local`).
- The one-line legacy re-export shims (`src/services/*.ts` top-level, `src/repositories/*.ts`, `src/analytics/*.ts`, `src/memory/{index,embeddings}.ts`) if consumers are pointed at canonical paths.
- Unused shadcn/ui primitives (verify via grep before deleting).

### UNKNOWN — still needs a decision, not blocking the plan above

- **Deployment target.** No `Dockerfile` / `vercel.json` / `wrangler.toml` is committed. `server.ts`'s `fetch(request, env, ctx)` signature is Cloudflare-Workers-flavored but generic enough to fit nitro's `node-server` or `cloudflare-module` presets. This doesn't block any file change in this plan — it's a nitro preset choice + hosting setup, best handled as a separate follow-up once the app builds cleanly without Lovable.
- **Google OAuth provider config in the Supabase dashboard.** Not a repo file — confirm the Google OAuth client is already configured for project `lkwvsqkgaoxchalhctci` in the Supabase dashboard, with redirect URLs updated for the self-hosted domain once one exists.
- **Lockfile duplication.** Both `bun.lock` and `package-lock.json` are committed. Pick one package manager; unrelated to Lovable but will surface as friction during the `@lovable.dev/*` package removal step (`bun install` vs `npm install` may resolve differently).
- **`AGENTS.md` beyond the Lovable block.** If the file has no other content once the Lovable banner is stripped, decide whether to delete it outright or repurpose it as a real contributor doc.

---

## Recommended execution order

1. **AI gateway → Gemini direct** (`ai/gateway.ts` + the 3 duplicated extractor fetchers). Independent of everything else; validates the trickiest technical translation (message-role mapping, JSON mode, error codes) in isolation.
2. **Auth → native Supabase OAuth** (`auth.tsx`, delete `integrations/lovable/`).
3. **MCP removal** (delete `lib/mcp/`, the 4 MCP-related route files, the consent route).
4. **`vite.config.ts` rewrite + package.json/bunfig.toml cleanup** — must come _after_ steps 2 and 3, since removing `@lovable.dev/cloud-auth-js` or `@lovable.dev/mcp-js` earlier would break imports that still reference them. The `mcpPlugin` removal from `vite.config.ts` is really part of step 3 but lands here alongside the full config rewrite.
5. **Error reporting swap** (`lib/lovable-error-reporting.ts` deletion + `__root.tsx` call-site update). No dependency on the other steps.
6. **Docs/misc cleanup** (`.lovable/`, `AGENTS.md`, error-string rewording). Any time, no code dependencies.

## Verification

- `bun install` (or chosen package manager) resolves with zero `@lovable.dev/*` packages in the tree.
- `vite dev` starts cleanly; `vite build` succeeds.
- `src/routeTree.gen.ts` regenerates without `/mcp`, `/.mcp/*`, `/.well-known/oauth-protected-resource`, `/.lovable/oauth/consent` entries.
- Manual smoke test: email/password sign-up + sign-in still works; Google sign-in redirects through Supabase and lands back authenticated; onboarding → dashboard flow intact.
- Coach chat (`/coach/:id`) produces a response — confirms the rewritten Gemini chat path and system/user role mapping work.
- Trigger a memory/graph/profile extraction (send a coach message with a durable fact, e.g. "I work night shifts as a nurse") and confirm a row lands in `memories`/`eg_nodes`/`user_profile_insights` — confirms the consolidated `chatJson` path works for all three extractors.
- Weekly Insights (`/insights`) regenerates successfully — second consumer of `chatText`.
- Hitting old MCP routes (`/mcp`, `/.well-known/oauth-protected-resource`) returns 404.
- Force a client error and confirm it lands in the browser console instead of throwing on a missing `window.__lovableEvents`.

---

## Status

- [x] `src/ai/gateway.ts` rewritten to call Gemini directly (chat + embeddings), signatures preserved.
- [ ] `src/memory/extractor.ts`, `src/services/graph/extractor.ts`, `src/services/profile/updater.ts` consolidated onto `chatJson`.
- [ ] Google OAuth swapped to native Supabase (`auth.tsx`, delete `integrations/lovable/`).
- [ ] MCP server removed.
- [ ] `vite.config.ts` rewritten; `package.json` / `bunfig.toml` cleaned up.
- [ ] Lovable error reporting replaced with `console.error`.
- [ ] Lovable-flavored error strings reworded in Supabase integration files.
- [ ] `.lovable/`, `AGENTS.md` Lovable block, `.env` cleaned up.
- [ ] Build/smoke-test verification pass.
