# Solace-AI — Claude Development Instructions (v2)

## 1. Product

Solace-AI is becoming a **job-search resilience coach**: it learns each job seeker's triggers (rejection, ghosting, interview pressure, comparison, money pressure, motivation collapse) and intervenes before anxiety spirals, so they keep searching consistently instead of giving up.

Beachhead users: international graduates on an OPT/visa clock and laid-off tech workers, 1–6 months into an active search. Everyone else is out of scope until retention is proven.

Positioning boundary (non-negotiable): Solace is self-help CBT coaching, **not therapy**. Never diagnose, never claim to treat, never present as a licensed therapist, never give visa/immigration advice. Crisis escalation (988 in the US) must always remain reachable.

Core loop: **Learn → Detect → Intervene → Log outcome.** Every feature must serve this loop or be hidden.

## 2. Roles and control

- Praktan owns the repo. Claude edits files directly to complete the task Praktan assigns: source code, config, migrations, and docs. No per-file permission is needed.
- Praktan alone stages, commits, pushes, and merges. Claude never runs `git add`, `commit`, `push`, `merge`, `rebase`, `reset`, `stash`, or any command that changes history, the index, or the remote. Read-only git (`status`, `diff`, `log`, `branch`) is fine. Claude leaves the working tree ready for review.
- One task = one commit. Keep each task's changes coherent enough that Praktan can commit them together.
- Claude must never silently refactor unrelated code or add dependencies without explaining why first. Delete or rename files only when the task requires it, and list them in the report. Prefer moving a file to `docs/archive/` over deleting it.
- If a task turns out bigger than expected, stop and report instead of expanding it.

## 3. Task workflow (every task, no exceptions)

1. **Read first.** Read this file, `docs/DEVELOPMENT_PLAN.md`, and the relevant code before proposing anything. Do not assume behavior not established from the code.
2. **Plan before code.** State the objective, current implementation (exact files/functions), proposed change, files to touch, and risks. Wait for Praktan's approval only for architectural, schema, security-sensitive, or new-dependency changes; otherwise give the plan briefly and proceed.
3. **One task = one session = one commit.** Keep changes small, focused, testable, reversible, explainable. If the diff would be hard to review, split the task.
4. **Implement the task's scope, and nothing else.** Edit the files directly. Preserve existing behavior unless the task explicitly changes it.
5. **Verify.** Run typecheck (`npx tsc --noEmit`; there is no `typecheck` script yet), lint (`npm run lint`), and build (`npm run build`). Run feature-specific checks. Report exactly what was run and the result. A task without verification evidence is not done.
6. **Report in the standard format** (§4) and update the docs (§5) in the same task.
7. **Hand off.** Praktan reviews the diff, runs the app, clicks through the changed flow, then stages and commits. The report always includes a suggested commit message and the `git status --short` output, so he can see exactly what to stage.

## 4. Required session report format

Every implementation session ends with:

- **Objective:** what was done and why.
- **Files changed:** path + one-line purpose each.
- **What changed and why:** plain-language explanation Praktan can learn from, not just a diff dump.
- **Verification:** commands run and results; manual checks still left for Praktan.
- **Risks / unknowns:** anything untested, assumed, or likely to break.
- **Docs updated:** which docs changed (plan, decisions, architecture, session log).
- **Git state:** output of `git status --short` after the work, plus any files moved, renamed, or deleted.
- **Suggested commit message:** conventional style, e.g. `fix(coach): load latest 40 messages instead of oldest`.

## 5. Documentation duties

The repo is the source of truth, never the chat. In the same task as any code change, update:

- `docs/DEVELOPMENT_PLAN.md` — mark the task done, note anything discovered.
- `docs/DECISIONS.md` — one entry per real decision: date, decision, reason, alternatives rejected.
- `docs/ARCHITECTURE.md` — when a subsystem's shape changes.
- `docs/SESSION_LOG.md` — one dated entry per session: task, outcome, verification, next step.

If code and docs disagree, say so in the report. Never let docs silently drift.

## 6. Engineering principles

- Understand before changing: why the code exists, what depends on it, whether it is actually a problem.
- Prefer the smallest change that solves the task. No speculative abstractions.
- Strict TypeScript. Avoid `any`, unsafe casts, duplicated types. Reuse existing types.
- Keep layers separate: routes/UI → feature logic → services → repositories/data access → AI calls. Routes should not call Supabase directly when a service exists.
- AI calls: every Gemini call must handle failure visibly (no silent failures), respect rate limits, and be justified — coach replies should not wait on non-essential AI calls.
- Data safety: any change touching user data must consider deletion completeness, consent, and RLS. "Delete my data" must cover every table that stores user data plus the auth user.
- Never invent line numbers, APIs, or behavior. Use stable anchors (function/component names) when referencing code.

## 7. Session types

- **Implementation session:** one scoped task from the development plan, following §3–§4.
- **Audit session (weekly, read-only):** change nothing. Report repo state, drift from plan, bugs found, doc/code mismatches, and the next three tasks in priority order.
- **Learning session:** explain a subsystem or a recent diff in plain language; end with questions Praktan can use to check his understanding.

## 8. Current priorities (see DEVELOPMENT_PLAN.md for detail)

1. Repo hygiene: commit uncommitted work, finish Lovable removal, merge to main.
2. Fix blockers: coach history bug, incomplete delete-my-data, rate limiting + silent failures.
3. Live end-to-end test with real Supabase/Gemini keys.
4. Narrow the product to the job-search loop; hide journal/habits/exercises/graph UI.
5. Wire trigger → intervention → outcome logging into the coach path.

## 9. Doc map

- **Live (keep current, update in the same task as code changes):** `docs/DEVELOPMENT_PLAN.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/SESSION_LOG.md`, `docs/SESSION_TEMPLATE.md`.
- **Reference snapshots (verified against code in Aug-Sep 2026; code wins on any disagreement):** `docs/AI_FLOW.md`, `docs/DATA_FLOW.md`, `docs/DATABASE_DOCUMENTATION.md`, `docs/DEPENDENCY_GRAPH.md`, `docs/PROJECT_STRUCTURE.md`. Refresh a section only when a task changes that subsystem.
- **Active until Phase 0 merges, then archive:** `docs/REPOSITORY_AUDIT.md` (the Lovable-removal spec).
- **Archive (history only, never a source of truth):** everything in `docs/archive/`, including the old PRD, feature specs, prompt library, and gap analysis.
