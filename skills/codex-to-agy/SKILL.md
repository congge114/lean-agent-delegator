---
name: codex-to-agy
description: Trigger ONLY for huge-context cross-repo architecture synthesis, large multi-file specification/design audits, independent second-opinion reviews, or when the user explicitly asks Codex to delegate to Antigravity CLI (`agy`). Keep coding, file edits, debugging, tests, and routine exploration on Codex.
---

# Codex -> Antigravity CLI Lean Delegation SOP (High-Codex / Low-AGY)

Keep **>= 80% of coding, debugging, testing, and routine repo work on Codex**. Call headless **Antigravity CLI (`agy --print`)** only for bounded huge-context synthesis, multi-document architecture analysis, or independent high-stakes review.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Strict Routing Gate

### Keep on Codex (DO NOT call `agy`)
- Routine coding, config changes, types/schemas, utilities, boilerplate, docs, bug fixes, unit tests, and normal single-module exploration.
- Small post-delegation adjustments (`<= 30` lines): handle directly in Codex.

### Delegate to Antigravity CLI ONLY when at least one holds
1. **Huge-context cross-module or multi-doc synthesis** where offloading broad reading protects Codex's context budget.
2. **Independent second-opinion architecture / diff review** (security, migrations, concurrency hazards) using read-only `--mode plan`.
3. **Explicit user instruction** (e.g., "delegate this to Antigravity CLI") — pass a compact, deterministic Task Brief.

## 2. Compact Task Brief (`.lean_agy_task.md`)

Write or overwrite `.lean_agy_task.md` in the workspace root.
- **Forbidden:** Codex thinking traces, full chat history, redundant prose.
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

- **Read-only review / synthesis (most common):**
  ```bash
  node "$HOME/.codex/skills/codex-to-agy/scripts/agy-lean-exec.mjs" \
    --mode plan \
    --effort low \
    --task-file .lean_agy_task.md
  ```
- **Bounded edits:**
  ```bash
  node "$HOME/.codex/skills/codex-to-agy/scripts/agy-lean-exec.mjs" \
    --mode accept-edits \
    --effort low \
    --task-file .lean_agy_task.md
  ```
- **Effort & model:** Default `low`; escalate to `--effort medium` only for deep multi-module audits. Optional `--model <slug>` (defaults to `$LEAN_AGY_MODEL` or CLI default).
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  agy --print --mode plan --sandbox --disable-slash-commands --effort low --print-timeout 15m \
    "Read ONLY .lean_agy_task.md and complete its bounded objective. Do not delegate to another CLI agent. Return 3-8 concise bullet lines with exact file paths and findings."
  ```

## 4. Verification, Retry Cap (`<= 1`), and Cleanup

1. Review the returned findings or `git diff` in Codex.
2. **Hard retry cap = 1:** Handle minor follow-ups locally in Codex.
3. Delete `.lean_agy_task.md` once integrated and summarize concisely for the user.
