---
name: claude-to-codex
description: Trigger ONLY for heavy algorithmic/concurrency/systems implementation, large deterministic multi-file core rewrites (>=4 coupled modules), or when the user explicitly asks Claude Code to delegate to Codex CLI. Keep repo exploration, planning, configs, types, utilities, boilerplate, docs, reviews, and small fixes on Claude Code.
---

# Claude Code -> Codex CLI Lean Delegation SOP (High-Claude / Low-Codex)

Keep **>= 80% of codebase exploration, planning, routine editing, and review on Claude Code**. Delegate to local **Codex CLI** only for bounded, heavy implementation tasks where Codex excels — with zero background plugin/memory/MCP bloat.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Strict Routing Gate

### Keep on Claude Code (DO NOT call Codex)
- All upfront & closing work: requirement analysis, searching/reading the repo, architecture, exact file/line localization, type/interface design, edge-case derivation, `git diff` review, full test verification, and user summary.
- Routine edits: configs (JSON/YAML/TOML/env/CI), types/schemas, simple utilities, CRUD/glue/boilerplate, docs/comments, small bug fixes, narrow unit tests, or clear edits `<= ~150` lines.
- Small post-delegation fixups (`<= 30` lines, missing imports, minor edge/lint tweaks): fix directly in Claude Code.

### Delegate to Codex ONLY when at least one holds
1. **Heavy algorithms, concurrency, or systems logic** (complex data structures, lock/async race handling, parsers, binary protocols, performance-critical numerical code).
2. **Complex core domain engines** (multi-state machines, rule engines, transactional pipelines).
3. **Large deterministic multi-file core rewrites** (`>= 4` tightly coupled core files once contracts are finalized).
4. **Explicit user instruction** (e.g., "hand this off to Codex") — Claude Code must still finish 100% of research, file localization, and contract design first.

## 2. Compact Task Brief (`.lean_codex_task.md`)

Write or overwrite `.lean_codex_task.md` in the workspace root.
- **Forbidden:** Claude thinking traces, conversation history, lengthy rationale, rejected options, full-file dumps.
- **Hard budget:** `<= 150` lines (~1500 tokens); anchor snippets limited to 5–20 local lines.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <deterministic change 1>
- `<rel/path>:<line or symbol>`: <deterministic change 2>

## Contracts & Edge Cases
- Signatures / I/O types: <finalized contracts>
- Edge cases & invariants: <already derived by Claude Code>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Codex does not scan the repo

## Do Not Touch
- Out-of-scope files, public APIs, and architecture boundaries

## Verify
- <Single narrow verification command; never full-repo heavy suites>
```

## 3. Batched Lean Execution

- **Ask before launching (Codex model selection):** If the user did not explicitly specify a Codex model in the current turn, **ask the user which Codex model to use before launching** (you may offer available slugs from their local Codex config/catalog plus "use `~/.codex/config.toml` default", and optionally confirm `low` vs `medium` effort). If the user already specified a model, launch directly with `--model <slug>`.

Consolidate all related Codex edits into **one single** call (disable memories/plugins/apps/browser_use and local `config.toml` MCP servers automatically via the launcher):

```bash
node "$HOME/.claude/skills/claude-to-codex/scripts/codex-lean-exec.mjs" \
  --model <user-selected-model> \
  --effort low \
  --task-file .lean_codex_task.md
```

- **Effort tier:** Default `low` (Claude Code already finished the hard design). Escalate to `--effort medium` only for hard algorithms/concurrency/deep refactors. Never use `high`/`xhigh`/`max`/`ultra` unless explicitly requested.
- **Model & optional overrides:** Pass `--model <slug>` with the user's chosen model (omit `--model` only if the user chooses `~/.codex/config.toml` default); pass `--keep-mcp <name>` only when an external docs MCP is genuinely required.
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  codex exec --ephemeral -s workspace-write \
    --disable memories --disable plugins --disable apps --disable browser_use \
    -c 'memories.use_memories=false' -c 'memories.generate_memories=false' \
    -m <user-selected-model> \
    -c model_reasoning_effort="low" \
    "Read ONLY .lean_codex_task.md and apply the exact edits specified. Do not scan unrelated files. Run only Verify (at most 1 fix attempt), then summarize modified files and result in 3-6 lines."
  ```

## 4. Diff Review, Retry Cap (`<= 1`), and Cleanup

1. After Codex exits, run `git status` and `git diff` in Claude Code and execute full verification.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations directly in Claude Code. Only for major core-logic drift, replace `.lean_codex_task.md` with a minimal delta brief and retry **at most once**; if still failing, finish directly in Claude Code.
3. Remove `.lean_codex_task.md` once verified and summarize concisely for the user.
