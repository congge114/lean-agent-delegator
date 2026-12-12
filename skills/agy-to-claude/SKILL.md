---
name: agy-to-claude
description: Balanced, low-overhead delegation from Antigravity to local Claude Code CLI (`claude -p`). Trigger for substantive feature coding, multi-file refactors, frontend/UI component architecture, tricky multi-layer debugging, independent code reviews, or when the user asks to delegate to Claude Code (e.g., "交给 Claude / 让 Claude 写"). Keep broad repo discovery, planning, tiny quick tweaks, and final review on Antigravity.
---

# Antigravity -> Claude Code Balanced Lean Delegation SOP

Divide work **rationally by each agent's strengths** — do not artificially force Antigravity to do all coding alone, and do not dump unlocalized repo scanning onto Claude Code. Antigravity leads planning, context discovery, and integration review; headless **Claude Code (`claude -p`)** handles focused feature coding, UI/frontend implementation, idiomatic multi-file refactors, and reviews with strict MCP isolation and a turn cap.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Balanced Strengths-Based Division

### Best Handled Directly on Antigravity
- **Upfront & closing orchestration:** requirement breakdown, broad codebase/doc discovery, architecture & module boundaries, finalized contracts, `git diff` review, full regression tests, and concise user summaries.
- **Tiny / immediate edits:** quick typos, minor config/doc tweaks, trivial single-spot fixes (`<= ~30` lines), or small post-delegation polish (`<= 30` lines, missing imports, minor formatting/type tweaks).

### Best Delegated to Claude Code
1. **Substantive feature coding & idiomatic multi-file refactors** once scope and interfaces are clear.
2. **Frontend / UI component architecture & polish** (interactive flows, state management, layout/CSS/accessibility).
3. **Subtle multi-layer debugging & targeted fixes** after Antigravity localizes the failing path, or **independent read-only reviews** (`--permission-mode plan`).
4. **Explicit user instruction** (e.g., "delegate this to Claude Code" / "交给 Claude 实现") — Antigravity still supplies a focused, localized Task Brief first.

## 2. Compact Task Brief (`.lean_claude_task.md`)

Write or overwrite `.lean_claude_task.md` in the workspace root.
- **Avoid bloat:** Do not paste thinking traces, chat history, background narratives, rejected designs, or full-file dumps.
- **Budget:** Keep concise (`<= 150` lines / ~1500 tokens); anchor snippets limited to 5–20 local lines.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <clear change 1>
- `<rel/path>:<line or symbol>`: <clear change 2>

## Contracts & Edge Cases
- Signatures / props / state contracts: <finalized by Antigravity>
- Edge cases & error handling: <key invariants>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Claude does not scan the repo

## Do Not Touch
- Out-of-scope modules, APIs, and styling tokens

## Verify
- <Single narrow verification command; e.g. single test file or typecheck>
```

## 3. Batched Lean Execution

Batch related edits into **one** headless Claude Code call (`--strict-mcp-config`, `--no-session-persistence`, `--max-turns 8`, `--effort low`):

```bash
node "$HOME/.gemini/skills/agy-to-claude/scripts/claude-lean-exec.mjs" \
  --effort low \
  --max-turns 8 \
  --task-file .lean_claude_task.md
```

- **Pre-approving a single verify command (optional):** pass `--allowed-tool "Bash(npm test *)"` (or `pytest`, `tsc`, etc.) so headless `acceptEdits` mode can run the narrow Verify command without prompting.
- **Read-only second-opinion / audit mode:** pass `--permission-mode plan --max-turns 4`.
- **Effort & model:** Use `--effort low` for well-specified tasks and `--effort medium` for deep refactors or complex UI architecture; pass `--model sonnet` (or leave unset to inherit `$LEAN_CLAUDE_MODEL` / CLI default).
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

1. Inspect `git status` and `git diff` on Antigravity and run verification checks.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations locally. Only for substantial core drift, write a minimal delta brief and re-run **at most once**; otherwise finish directly on Antigravity.
3. Delete `.lean_claude_task.md` once verified and report concisely to the user.
