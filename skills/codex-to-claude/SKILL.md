---
name: codex-to-claude
description: Balanced, low-overhead delegation from Codex CLI to Claude Code CLI (`claude -p`). Trigger for frontend/UI architecture and polish, nuanced multi-file idiomatic refactors, prose/docs-heavy deliverables, high-stakes second-opinion code reviews, or when the user asks Codex to delegate to Claude Code (e.g., "交给 Claude / 让 Claude 写").
---

# Codex -> Claude Code Balanced Lean Delegation SOP

Divide work **rationally by each agent's strengths**. Codex leads backend/systems coding, algorithms, and test-driven iteration; headless **Claude Code (`claude -p`)** handles UI/frontend architecture, nuanced idiomatic refactors, complex cross-file polish, or independent code reviews with strict MCP isolation and a turn ceiling.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Balanced Strengths-Based Division

### Best Handled Directly in Codex
- Backend/systems logic, algorithmic work, test loops, quick config/type edits, and small post-delegation fixups (`<= 30` lines).

### Best Delegated to Claude Code
1. **Frontend / UI/UX component architecture & polish** (interactive flows, accessibility/CSS layout, design-system components).
2. **Nuanced cross-module idiomatic refactors** where clean readability and multi-file ergonomics matter.
3. **High-stakes second-opinion review** (security, API ergonomics, or release diff audit via `--permission-mode plan`).
4. **Explicit user instruction** (e.g., "delegate this to Claude Code" / "交给 Claude 做") — Codex still prepares a clear, localized Task Brief first.

## 2. Compact Task Brief (`.lean_claude_task.md`)

Write or overwrite `.lean_claude_task.md` in the workspace root.
- **Avoid bloat:** Do not paste Codex thinking traces, full chat history, rejected alternatives, or full-file dumps.
- **Budget:** `<= 150` lines (~1500 tokens); snippets limited to 5–20 anchor lines.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <clear change 1>
- `<rel/path>:<line or symbol>`: <clear change 2>

## Contracts & Edge Cases
- Signatures / props / state contracts: <finalized by Codex>
- Edge cases & error handling: <key invariants>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Claude does not scan the repo

## Do Not Touch
- Out-of-scope modules, APIs, and architecture boundaries

## Verify
- <Single narrow verification command; or "None (plan/review only)">
```

## 3. Batched Lean Execution

Batch related work into **one** headless Claude Code call (`--strict-mcp-config`, `--no-session-persistence`, `--max-turns 8`, `--effort low`):

```bash
node "$HOME/.codex/skills/codex-to-claude/scripts/claude-lean-exec.mjs" \
  --effort low \
  --max-turns 8 \
  --task-file .lean_claude_task.md
```

- **Read-only audit / review:** pass `--permission-mode plan --max-turns 4`.
- **Pre-approve a narrow verify command (optional):** pass `--allowed-tool "Bash(npm test *)"`.
- **Effort & model:** Default `low`; use `--effort medium` for deep refactors or intricate UI work. Optional `--model <alias>` (defaults to `$LEAN_CLAUDE_MODEL` or CLI default).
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

1. Inspect `git status` and `git diff` in Codex and run verification.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations directly in Codex. Only for substantial drift, write a minimal delta brief and retry **at most once**; otherwise take over in Codex.
3. Delete `.lean_claude_task.md` once verified and summarize concisely for the user.
