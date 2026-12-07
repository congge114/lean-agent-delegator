---
name: agy-to-claude
description: Trigger ONLY for complex cross-module refactors, intricate frontend/UI component architecture, subtle root-cause debugging, or when the user explicitly asks to delegate to Claude Code CLI. Keep discovery, planning, configs, types, utilities, boilerplate, docs, reviews, and small fixes on Antigravity.
---

# Antigravity -> Claude Code Lean Delegation SOP (High-AGY / Low-Claude)

Keep **>= 80% of repo discovery, planning, routine coding, and review on Antigravity**. Call headless **Claude Code (`claude -p`)** only for bounded, high-leverage coding or refactoring tasks with strict MCP isolation and a hard turn cap.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Strict Routing Gate

### Keep on Antigravity (DO NOT call Claude Code)
- All upfront & closing work: requirement breakdown, full codebase search/reading, architecture, file/line localization, interface & data-structure design, edge-case derivation, `git diff` review, full test regression, and final summaries.
- Routine edits: config files, type definitions, simple utilities, CRUD/boilerplate, docs/README/comments, simple bug fixes, small unit tests, and clear edits `<= ~150` lines.
- Post-delegation micro-fixups (`<= 30` lines, missing imports, minor formatting/type tweaks): fix locally on Antigravity.

### Delegate to Claude Code ONLY when at least one holds
1. **Intricate cross-module refactor** (`>= 4` tightly coupled modules requiring nuanced idiomatic rewrites).
2. **Complex UI/frontend architecture** (stateful interactive components, accessibility/layout overhaul, multi-file design system implementation).
3. **Subtle multi-layer bug fix** where a targeted second implementation pass is explicitly warranted after Antigravity has localized the failing path.
4. **Explicit user instruction** (e.g., "delegate this to Claude Code") — Antigravity must still complete full localization and contract design first.

## 2. Compact Task Brief (`.lean_claude_task.md`)

Write or overwrite `.lean_claude_task.md` in the workspace root.
- **Forbidden:** Antigravity thinking traces, conversation history, background narratives, rejected designs, full-file dumps.
- **Hard budget:** `<= 150` lines (~1500 tokens); anchor snippets limited to 5–20 local lines.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <deterministic change 1>
- `<rel/path>:<line or symbol>`: <deterministic change 2>

## Contracts & Edge Cases
- Signatures / props / state contracts: <finalized by Antigravity>
- Edge cases & error handling: <already derived>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Claude does not scan the repo

## Do Not Touch
- Out-of-scope modules, APIs, and styling tokens

## Verify
- <Single narrow verification command; e.g. single test file or typecheck>
```

## 3. Batched Lean Execution

Batch all related edits into **one** headless Claude Code call (`--strict-mcp-config`, `--no-session-persistence`, `--max-turns 8`, `--effort low`):

```bash
node "$HOME/.gemini/skills/agy-to-claude/scripts/claude-lean-exec.mjs" \
  --effort low \
  --max-turns 8 \
  --task-file .lean_claude_task.md
```

- **Pre-approving a single verify command (optional):** pass `--allowed-tool "Bash(npm test *)"` (or `pytest`, `tsc`, etc.) so headless `acceptEdits` mode can run the narrow Verify command without prompting.
- **Read-only second-opinion / audit mode:** pass `--permission-mode plan --max-turns 4`.
- **Effort & model:** Default `--effort low` (escalate to `medium` only for deep refactors); pass `--model sonnet` (or leave unset to inherit `$LEAN_CLAUDE_MODEL` / CLI default).
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  claude -p "Read ONLY .lean_claude_task.md and apply the exact edits specified. Do not scan unrelated files. Run only Verify (max 1 fix attempt), then summarize in 3-6 lines." \
    --permission-mode acceptEdits \
    --no-session-persistence \
    --strict-mcp-config \
    --max-turns 8 \
    --effort low
  ```
- **No tight polling:** Wait cleanly for exit.

## 4. Diff Review, Retry Cap (`<= 1`), and Cleanup

1. Inspect `git status` and `git diff` on Antigravity and run full regression checks.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations locally. Only for substantial core drift, write a minimal delta brief and re-run **at most once**; otherwise finish directly on Antigravity.
3. Delete `.lean_claude_task.md` once verified and report concisely to the user.
