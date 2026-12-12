---
name: codex-to-agy
description: Balanced, low-overhead delegation from Codex CLI to Antigravity CLI (`agy --print`). Trigger for large-context cross-repo/multi-doc synthesis, architecture & specification design/audits, independent second-opinion diff reviews, parallel bounded implementation slices, or when the user asks Codex to delegate to Antigravity (e.g., "交给 agy / 让 Antigravity 做").
---

# Codex -> Antigravity CLI Balanced Lean Delegation SOP

Divide work **rationally by each agent's strengths**. Codex leads focused coding, debugging, and test iteration; headless **Antigravity CLI (`agy --print`)** handles large-context cross-repo synthesis, architecture planning/audits, independent second-opinion reviews, or bounded implementation slices via a compact Task Brief and lean flags.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Balanced Strengths-Based Division

### Best Handled Directly in Codex
- Local focused coding, quick edits, debugging loops, unit tests, and minor post-delegation fixups (`<= 30` lines).

### Best Delegated to Antigravity CLI (`agy`)
1. **Large-context cross-module or multi-doc synthesis** (architecture plans, migration blueprints, broad codebase surveys) where Antigravity's long-context reasoning excels.
2. **Independent second-opinion architecture / diff review** (security, migrations, concurrency hazards, release readiness) using read-only `--mode plan`.
3. **Bounded implementation / documentation slices** where handing off a self-contained spec to `agy --mode accept-edits` speeds up delivery.
4. **Explicit user instruction** (e.g., "delegate this to Antigravity" / "交给 agy 做") — pass a compact, deterministic Task Brief.

## 2. Compact Task Brief (`.lean_agy_task.md`)

Write or overwrite `.lean_agy_task.md` in the workspace root.
- **Avoid bloat:** Do not dump Codex thinking traces, full chat history, or redundant prose.
- **Budget:** `<= 150` lines (~1500 tokens).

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

Consolidate related work into **one** headless `agy --print` call (`--disable-slash-commands`, `--sandbox`, `--effort low`):

- **Read-only review / synthesis:**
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
- **Effort & model:** Use `low` by default; escalate to `--effort medium` for deep multi-module architecture audits or complex synthesis. Optional `--model <slug>` (defaults to `$LEAN_AGY_MODEL` or CLI default).
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  agy --print --mode plan --sandbox --disable-slash-commands --effort low --print-timeout 15m \
    "Read ONLY .lean_agy_task.md and complete its bounded objective. Do not delegate to another CLI agent. Return 3-8 concise bullet lines with exact file paths and findings."
  ```

## 4. Verification, Retry Cap (`<= 1`), and Cleanup

1. Review the returned findings or `git diff` in Codex.
2. **Hard retry cap = 1:** Handle minor follow-ups (`<= 30` lines) locally in Codex; retry with a minimal delta brief at most once for major drift.
3. Delete `.lean_agy_task.md` once integrated and summarize concisely for the user.
