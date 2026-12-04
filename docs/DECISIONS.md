# Decisions Log

One entry per real decision. Format: date, decision, reason, alternatives rejected. Newest first. If a decision is reversed, add a new entry that supersedes the old one; never edit history.

## 2026-12-04 — Archive REPOSITORY_AUDIT.md; Phase 0 merge landed

- **Decision:** `docs/REPOSITORY_AUDIT.md` moved to `docs/archive/` with an ARCHIVED banner. `refactor/remove-lovable` was fast-forward merged into `main` (`4716195`).
- **Reason:** The audit only existed to drive the Lovable removal, which is finished and merged. Keeping it in `docs/` would present a completed migration spec as live.
- **Alternatives rejected:** Deleting it (it records why the Gemini-direct, Supabase-native-OAuth, and drop-MCP choices were made). Keeping it live (misleading).

## 2026-12-03 — npm is the package manager; error reporting is console-only

- **Decision:** `package-lock.json` is the only lockfile; `bun.lock` and `bunfig.toml` are deleted. The root error boundary logs with `console.error`; Lovable's reporter hook is removed with no replacement service.
- **Reason:** Praktan runs npm, `package-lock.json` is newer (Sep) than `bun.lock` (Jul), and `bunfig.toml` was mostly a Lovable package allowlist. The Lovable reporter only worked inside Lovable's editor, so it did nothing in this app.
- **Alternatives rejected:** Keeping bun (not used day to day). Adding Sentry now (cost and setup before there are users; can be added later without touching this change).

## 2026-12-01 — Claude edits files and docs directly; Praktan alone commits

- **Decision:** Claude edits source, config, migrations, and docs directly. Praktan alone stages, commits, pushes, and merges, and every task ends with a report covering what changed, why, verification, and a suggested commit message. Plan approval is needed only for architectural, schema, security-sensitive, or new-dependency changes.
- **Reason:** Faster iteration while keeping Praktan as the single reviewer and committer. Supersedes the earlier "within approved scope only" wording.
- **Alternatives rejected:** Advisor-only workflow where Praktan applies every change by hand (slow, now archived). Claude committing its own work (breaks ownership and review).

## 2026-12-01 — Legacy docs triaged: keep as-built references, archive the rest

- **Decision:** Promoted `*_NEW` docs to `ARCHITECTURE.md`, `DECISIONS.md`, `DEVELOPMENT_PLAN.md`. Kept `AI_FLOW`, `DATA_FLOW`, `DATABASE_DOCUMENTATION`, `DEPENDENCY_GRAPH`, `PROJECT_STRUCTURE` as reference snapshots with a status banner (code wins). Kept `REPOSITORY_AUDIT` until the Lovable removal merges. Moved to `docs/archive/`: `FEATURE_GAP_ANALYSIS`, `DEVELOPMENT_WORKFLOW`, and the project-only PRD, FEATURE_SPECS, PROMPT_LIBRARY, PROJECT_OVERVIEW, old ADRs, TECH_STACK, CODING_STANDARDS, SECURITY, TESTING_STRATEGY.
- **Reason:** The five snapshots are code-verified and expensive to recreate. The archived docs describe the retired broad product or name the wrong stack (OpenAI, Vercel), and would mislead future sessions.
- **Alternatives rejected:** Deleting the old docs (history is cheap to keep in git). Rewriting all snapshots now (large effort; refresh per task instead).

## 2026-11-30 — Pivot to job-search resilience coach

- **Decision:** Solace becomes a job-search resilience coach for international graduates on an OPT clock and laid-off tech workers 1–6 months into an active search.
- **Reason:** Frequent, predictable triggers make the learn→detect→intervene→log loop testable and retainable; founder-market fit; reachable users. A general wellness app proves nothing and has no payer.
- **Alternatives rejected:** International students broadly (pain too infrequent), university students generally (same problem, more competition), employed professionals (best consumer payer but no access or insight), therapy clients between sessions (best long-term business base, but needs clinical credibility/network we don't have yet — kept as pivot option).

## 2026-11-30 — Keep our own memory engine; no vendor adoption yet

- **Decision:** Supabase memory store stays the system of record. Build the trigger taxonomy, intervention choice, and outcome learning ourselves.
- **Reason:** Deletion, consent, and auditability control matter for mental-health data; no vendor sells the moat layer. Supermemory's benchmarks are self-reported; HIPAA BAA starts at $399/month.
- **Alternatives rejected:** Adopting Supermemory now. Revisit only after a bake-off (30–50 scripted multi-session scenarios measuring recall precision, contradiction handling, latency, cost) behind our own interface.

## 2026-11-30 — Payer model: B2B first

- **Decision:** Revenue comes from staffing/outplacement firms first, universities as credibility/distribution, employed switchers as secondary consumer revenue. Unemployed users are free acquisition, never the revenue base.
- **Reason:** Staffing firms earn placement fees, so candidate persistence has direct ROI. Universities buy mental-health platforms but sales are slow (RFPs, board approvals).
- **Alternatives rejected:** Consumer-only subscription for job seekers (users can't pay; success means churn).

## 2026-11-30 — Rename required; Sthirta is the leading candidate

- **Decision:** "Solace" is taken in mental health; rename to a coined desi-rooted name. Sthirta (steadiness) leads; Sahaj and Dhiraj are runners-up, pending trademark/domain/App Store checks.
- **Reason:** Obvious dictionary words (Sukoon, Hausla, Sthir, Aasra, Thahraav, Dhira) are all taken in mental health; AASRA is a suicide-prevention helpline and untouchable.
- **Alternatives rejected:** Keeping Solace; spending more than two days on naming.

## 2026-11-30 — Positioning boundary: coaching, never therapy

- **Decision:** Solace is self-help CBT coaching. No diagnosis, no treatment claims, no therapist framing, no visa advice. Crisis escalation to 988 (US) always reachable.
- **Reason:** Safety and regulation (e.g., Illinois and Nevada prohibit AI providing therapy/therapeutic decision-making).

## Earlier decisions (from project history)

- **2026-08 — Exit Lovable:** rewrite vite.config.ts without the Lovable wrapper, call Gemini directly, native Supabase Google OAuth, remove the MCP subsystem. (Branch `refactor/remove-lovable`; finish and merge per DEVELOPMENT_PLAN Phase 0.)
- **Stack:** TanStack Start + React 19 + TypeScript, Supabase backend (pgvector for embeddings), Gemini called directly.
- **Workflow:** the AI implements within scope; Praktan reviews, tests, stages, commits, pushes, merges. The AI never commits or pushes.
