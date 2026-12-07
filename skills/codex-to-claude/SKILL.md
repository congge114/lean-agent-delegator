---
name: codex-to-claude
description: Trigger ONLY for complex frontend/UI architecture, nuanced multi-file idiomatic refactors (>=4 modules), high-stakes second-opinion code review, or when the user explicitly asks Codex to delegate to Claude Code CLI. Keep backend/core coding, configs, types, utilities, tests, and small fixes on Codex.
---

# Codex -> Claude Code Lean Delegation SOP (High-Codex / Low-Claude)

Keep **>= 80% of codebase exploration, planning, backend/systems coding, and routine edits on Codex**. Invoke headless **Claude Code (`claude -p`)** only for bounded tasks where Claude adds clear leverage — with strict MCP isolation and a hard turn ceiling.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Strict Routing Gate

### Keep on Codex (DO NOT call Claude Code)
- All upfront & closing work: requirement breakdown, repo search/reading, file/line localization, interfaces/types, edge cases, `git diff` review, full regression verification, and final summary.
- Routine edits: configs, types/schemas, utilities, CRUD/boilerplate, docs/comments, simple bug fixes, unit tests, and clear changes `<= ~150` lines.
- Small post-delegation fixups (`<= 30` lines): fix directly in Codex.

### Delegate to Claude Code ONLY when at least one holds
1. **Complex UI/UX or frontend component architecture** (rich interactive flows, accessibility/CSS architecture, multi-component design polish).
2. **Nuanced cross-module refactor** (`>= 4` tightly coupled modules requiring careful idiomatic restructuring).
3. **High-stakes second-opinion review** (security, API ergonomics, or release diff audit via `--permission-mode plan`).
4. **Explicit user instruction** (e.g., "delegate this to Claude Code") — Codex must still finish 100% of discovery, localization, and contract spec first.

## 2. Compact Task Brief (`.lean_claude_task.md`)

Write or overwrite `.lean_claude_task.md` in the workspace root.
- **Forbidden:** Codex thinking traces, full chat history, rejected alternatives, full-file dumps.
- **Hard budget:** `<= 150` lines (~1500 tokens); snippets limited to 5–20 anchor lines.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <deterministic change 1>
- `<rel/path>:<line or symbol>`: <deterministic change 2>

## Contracts & Edge Cases
- Signatures / props / state contracts: <finalized by Codex>
- Edge cases & error handling: <already derived>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Claude does not scan the repo

## Do Not Touch
- Out-of-scope modules, APIs, and architecture boundaries

## Verify
- <Single narrow verification command; or "None (plan/review only)">
```

## 3. Batched Lean Execution

Batch all related work into **one** headless Claude Code call (`--strict-mcp-config`, `--no-session-persistence`, `--max-turns 8`, `--effort low`):

```bash
node "$HOME/.codex/skills/codex-to-claude/scripts/claude-lean-exec.mjs" \
  --effort low \
  --max-turns 8 \
  --task-file .lean_claude_task.md
```

- **Read-only audit / review:** pass `--permission-mode plan --max-turns 4`.
- **Pre-approve a narrow verify command (optional):** pass `--allowed-tool "Bash(npm test *)"`.
- **Effort & model:** Default `low`; escalate to `--effort medium` only for deep refactors. Optional `--model <alias>` (defaults to `$LEAN_CLAUDE_MODEL` or CLI default).
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  claude -p "Read ONLY .lean_claude_task.md and apply the exact edits specified. Do not scan unrelated files. Run only Verify (max 1 fix attempt), then summarize in 3-6 lines." \
    --permission-mode acceptEdits \
    --no-session-persistence \
    --strict-mcp-config \
    --max-turns 8 \
    --effort low
  ```

## 4. Diff Review, Retry Cap (`<= 1`), and Cleanup

1. Inspect `git status` and `git diff` in Codex and run full verification.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations directly in Codex. Only for substantial drift, write a minimal delta brief and retry **at most once**; otherwise take over in Codex.
3. Delete `.lean_claude_task.md` once verified and summarize concisely for the user.
