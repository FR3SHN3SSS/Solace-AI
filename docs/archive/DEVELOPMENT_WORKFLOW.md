> **ARCHIVED 2026-12-01.** Described an advisor-only workflow where Praktan applied every change by hand. Superseded by `CLAUDE.md` (Claude edits files; Praktan alone commits). History only.

# Solace-AI Development Workflow

## Purpose

Solace-AI is developed using a human-in-the-loop engineering workflow.

Claude provides analysis, architecture, implementation instructions, code snippets/diffs, debugging help, and code review.

The developer manually applies all changes.

## Standard Feature Cycle

1. Start from a clean Git working tree.
2. Create a focused feature/refactor branch.
3. Ask Claude to analyze the relevant feature and repository.
4. Review Claude's proposed architecture.
5. Manually implement the approved changes.
6. Run lint/build/tests and manual feature checks.
7. Review `git diff`.
8. Ask Claude to review the implementation when useful.
9. Commit the focused change.
10. Push the branch to GitHub.
11. Merge after review.

## Claude's Role

Claude is an advisor and reviewer, not an autonomous coding agent.

Claude must not:

- edit files
- apply patches
- commit
- push

Claude should provide:

- objective
- current implementation analysis
- proposed design
- files and exact locations
- focused diffs/code
- implementation order
- validation steps
- review checklist
- suggested commit message

## Repository Context

Primary documentation:

- `docs/REPOSITORY_AUDIT.md`
- `docs/PROJECT_STRUCTURE.md`
- `docs/DEPENDENCY_GRAPH.md`
- `docs/DATA_FLOW.md`
- `docs/AI_FLOW.md`
- `docs/DATABASE_DOCUMENTATION.md`
- `docs/FEATURE_GAP_ANALYSIS.md`

## Branching

Use focused branches such as:

```text
feature/mood-improvements
feature/insights-refactor
fix/journal-loading
refactor/memory-service
```

Keep commits focused and explainable.

## Core Principle

Do not optimize for how much code Claude can generate.

Optimize for how well the developer understands, reviews, tests, and owns every change.
