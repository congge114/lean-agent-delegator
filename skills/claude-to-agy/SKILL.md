---
name: claude-to-agy
description: Trigger ONLY for massive-context cross-repository synthesis, large architectural analysis/audits, independent second-opinion reviews of high-risk diffs, or when the user explicitly asks Claude Code to delegate to Antigravity CLI (`agy`). Keep routine coding, local file searches, edits, tests, and standard reviews on Claude Code.
---

# Claude Code -> Antigravity CLI Lean Delegation SOP (High-Claude / Low-AGY)

Keep **>= 80% of coding, local editing, and routine debugging on Claude Code**. Invoke headless **Antigravity CLI (`agy --print`)** only when you need bounded large-context synthesis, cross-module architecture verification, or a high-stakes second-opinion review.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Strict Routing Gate

### Keep on Claude Code (DO NOT call `agy`)
- Routine coding, config edits, type definitions, utilities, boilerplate, docs, small bug fixes, unit tests, and normal single-module file reading/searching.
- Post-delegation micro-fixups (`<= 30` lines): fix directly in Claude Code.

### Delegate to Antigravity CLI ONLY when at least one holds
1. **Large-context multi-module architectural synthesis** spanning many large files/docs where offloading broad context ingestion saves Claude Code's context window.
2. **High-stakes independent second-opinion review** (security, concurrency, migration plans, or large release diffs) using read-only `--mode plan`.
3. **Explicit user instruction** (e.g., "ask Antigravity CLI to review/implement this") — still pass a tight, bounded Task Brief.

## 2. Compact Task Brief (`.lean_agy_task.md`)

Write or overwrite `.lean_agy_task.md` in the workspace root.
- **Forbidden:** Claude thinking traces, full chat history, redundant prose.
- **Hard budget:** `<= 150` lines (~1500 tokens).

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Scope
- `<rel/path>`: <what to analyze, review, or edit>

## Contracts & Constraints
- Key invariants, interfaces, or review rubric

## Do Not Touch
- Out-of-scope modules (or "Read-only review; do not edit any files")

## Verify
- <Single narrow verification command, or "None (plan/review only)">
```

## 3. Batched Lean Execution

Consolidate into **one** headless `agy --print` call (`--disable-slash-commands`, `--sandbox`, `--effort low`):

- **Read-only architecture review / audit (most common):**
  ```bash
  node "$HOME/.claude/skills/claude-to-agy/scripts/agy-lean-exec.mjs" \
    --mode plan \
    --effort low \
    --task-file .lean_agy_task.md
  ```
- **Bounded implementation edits:**
  ```bash
  node "$HOME/.claude/skills/claude-to-agy/scripts/agy-lean-exec.mjs" \
    --mode accept-edits \
    --effort low \
    --task-file .lean_agy_task.md
  ```
- **Effort & model:** Default `low`; escalate to `--effort medium` only for complex architecture audits or large synthesis. Optional `--model <slug>` (defaults to `$LEAN_AGY_MODEL` or CLI default).
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  agy --print --mode plan --sandbox --disable-slash-commands --effort low --print-timeout 15m \
    "Read ONLY .lean_agy_task.md and complete its bounded objective. Do not delegate to another CLI agent. Return 3-8 concise bullet lines with exact file paths and findings."
  ```

## 4. Verification, Retry Cap (`<= 1`), and Cleanup

1. Review the returned findings or `git diff` in Claude Code.
2. **Hard retry cap = 1:** Handle minor follow-ups locally in Claude Code; never bounce small tweaks back and forth.
3. Delete `.lean_agy_task.md` after integrating results and report concisely to the user.
