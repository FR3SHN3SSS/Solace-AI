# Session Templates

Copy-paste these into Claude. One task per session.

## 1. Implementation session opener

```
Read CLAUDE.md, docs/DEVELOPMENT_PLAN.md, and docs/ARCHITECTURE.md.

Execute only this task: <task name from the plan>

Scope:
- Files you may touch: <list, or "propose the list first">
- Out of scope: <anything tempting but excluded>

Acceptance criteria:
- <observable behavior that must be true when done>
- Typecheck, lint, and build pass
- Docs updated (plan, decisions if any, session log)

Follow the CLAUDE.md workflow: state the plan (wait for my approval only
if it is architectural, schema, security-sensitive, or adds a dependency),
edit the files directly, update the docs, verify, and end with the standard
session report. Do not stage or commit; I do that.
```

## 2. Audit session opener (weekly, read-only)

```
Read CLAUDE.md, docs/DEVELOPMENT_PLAN.md, docs/ARCHITECTURE.md, and
docs/SESSION_LOG.md. Change nothing.

Audit the repo and report:
1. Current state vs. the plan (what's done, what's drifted)
2. Bugs or risks you can establish from the code, with file/function anchors
3. Places where docs and code disagree
4. Uncommitted or unpushed work, if detectable
5. The next three tasks in priority order, each scoped to one session

Do not invent behavior. If you cannot establish something from the code,
say so.
```

## 3. Learning session opener

```
Explain <subsystem or recent diff> in plain language:
1. What it does and why it exists
2. How data flows through it, step by step
3. The three most important design choices and their trade-offs
4. What would break first under load or edge cases
5. Five questions I should be able to answer about it

Assume I am preparing to explain this in an interview.
```

## 4. Standard session report (Claude fills this in)

```
## Objective
<what was done and why>

## Files changed
- `path` — <one-line purpose>

## What changed and why
<plain-language explanation>

## Verification
- Ran: <commands + results>
- Manual checks left for Praktan: <list>

## Risks / unknowns
<anything untested or assumed>

## Docs updated
<plan / decisions / architecture / session log>

## Git state
<`git status --short` output; files moved, renamed, or deleted>

## Suggested commit message
<conventional commit message>
```

## 5. Praktan's pre-commit checklist

- [ ] Read the full diff in VS Code. Every line explained or questioned.
- [ ] Ran build + dev server myself.
- [ ] Clicked through the changed flow in a real browser.
- [ ] Checked the session report's verification claims match what I see.
- [ ] Docs updated in the same change.
- [ ] Commit message says what and why.
- [ ] Pushed. (GitHub is the backup and the audit trail.)
