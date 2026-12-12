---
name: agy-to-codex
description: Trigger ONLY for complex core business logic, deep multi-file refactors (>=4 tightly coupled core modules), high-difficulty algorithms/concurrency, or when the user explicitly asks to delegate to Codex CLI. Keep discovery, architecture, types, configs, utilities, boilerplate, docs, reviews, and small fixes on Antigravity.
---

# Antigravity -> Codex CLI Lean Delegation SOP (High-AGY / Low-Codex)

Keep **>= 80% of reasoning, codebase discovery, design, and routine coding on Antigravity**. Call local **Codex CLI** only for bounded, high-leverage implementation bursts with minimal context overhead.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Strict Routing Gate

### Keep on Antigravity (DO NOT call Codex)
- All upfront & closing work: requirement breakdown, codebase search/reading, architecture, exact file/line localization, interfaces/data structures, edge-case derivation, `git diff` review, full regression tests, and summaries.
- Routine edits: configs (JSON/YAML/TOML/env/build), type definitions, simple utility functions, CRUD/glue/boilerplate, docs/README/comments, small bug fixes, narrow unit tests, or clear changes `<= ~150` lines.
- Post-delegation micro-fixups (`<= 30` lines, missing imports, minor type/edge tweaks): fix locally instead of re-calling Codex.

### Delegate to Codex ONLY when at least one holds
1. **Complex core business logic** (multi-state machines, deep domain rule engines, intricate transactional flows).
2. **Deep multi-file refactor** (`>= 4` tightly coupled core modules requiring substantial logic rewrites, not mechanical renames).
3. **Hard algorithms / concurrency / systems code** (locks, async races, binary protocols, numerical kernels).
4. **Explicit user instruction** (e.g., "delegate this to Codex") — Antigravity must still finish 100% of research, localization, and spec design first.

## 2. Compact Task Brief (`.lean_codex_task.md`)

Write or overwrite `.lean_codex_task.md` in the workspace root.
- **Forbidden:** chain-of-thought, chat history, background stories, rejected alternatives, full-file dumps.
- **Hard budget:** `<= 150` lines (~1500 tokens); snippets limited to 5–20 local anchor lines.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <deterministic change 1>
- `<rel/path>:<line or symbol>`: <deterministic change 2>

## Contracts & Edge Cases
- Signatures / I/O types: <finalized contracts>
- Edge cases & error handling: <already derived by Antigravity>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Codex does not scan the repo

## Do Not Touch
- Out-of-scope modules, public APIs, and architecture boundaries

## Verify
- <Single narrow verification command; never full-repo heavy suites>
```

## 3. Batched Lean Execution

- **Ask before launching (Codex model selection):** If the user did not explicitly specify a Codex model in the current turn, **ask the user which Codex model to use before launching** (you may offer available slugs from their local Codex config/catalog plus "use `~/.codex/config.toml` default", and optionally confirm `low` vs `medium` effort). If the user already specified a model, launch directly with `--model <slug>`.

Combine all related Codex work for the task into **one single** `.lean_codex_task.md` call (do not split small edits or fan out parallel worktrees unless slices are massive and strictly orthogonal):

```bash
node "$HOME/.gemini/skills/agy-to-codex/scripts/codex-lean-exec.mjs" \
  --model <user-selected-model> \
  --effort low \
  --task-file .lean_codex_task.md
```

- **Effort tier:** Default `low` (Antigravity already did the heavy reasoning). Escalate to `--effort medium` only for hard algorithms or deep multi-file refactors. Never use `high`/`xhigh`/`max`/`ultra` unless explicitly requested.
- **Model & optional overrides:** Pass `--model <slug>` with the user's chosen model (omit `--model` only if the user chooses `~/.codex/config.toml` default); pass `--keep-mcp <name>` (e.g. `context7`) only if an obscure API signature is unknown.
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  codex exec --ephemeral -s workspace-write \
    --disable memories --disable plugins --disable apps --disable browser_use \
    -c 'memories.use_memories=false' -c 'memories.generate_memories=false' \
    -m <user-selected-model> \
    -c model_reasoning_effort="low" \
    "Read ONLY .lean_codex_task.md and apply the exact edits specified. Do not scan unrelated files. Run only Verify (at most 1 fix attempt), then summarize modified files and result in 3-6 lines."
  ```
- **No tight polling:** Wait for process completion; never poll terminal/log state in a tight loop.

## 4. Diff Review, Retry Cap (`<= 1`), and Cleanup

1. After Codex exits, inspect `git status` and `git diff`, then run full verification on Antigravity.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations locally. Only if core logic drifted substantially, replace `.lean_codex_task.md` with a minimal delta brief and re-run **at most once**; if still failing, take over on Antigravity.
3. Delete `.lean_codex_task.md` once verified and report concisely to the user.
