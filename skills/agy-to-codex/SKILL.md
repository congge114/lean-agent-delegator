---
name: agy-to-codex
description: Balanced, low-overhead delegation from Antigravity to local Codex CLI. Trigger when implementing substantive features, multi-file edits/refactors, core business logic, algorithms/concurrency, test suites, or when the user asks to delegate to Codex (e.g., "交给 Codex / 让 Codex 写"). Keep broad repo discovery, planning, architecture, tiny quick tweaks, and final review on Antigravity.
---

# Antigravity -> Codex CLI Balanced Lean Delegation SOP

Divide work **rationally by each agent's strengths** — do not artificially force Antigravity to hoard all coding, and do not dump vague repo exploration onto Codex. Antigravity leads planning, context gathering, and verification; **Codex CLI** handles focused implementation, multi-file coding/refactors, core logic, and tests via a compact Task Brief and lean runtime flags.

> **Anti-recursion rule:** Never invoke this skill if `LEAN_DELEGATOR_DEPTH >= 1` or you are currently executing a `.lean_*_task.md` Task Brief.

## 1. Balanced Strengths-Based Division

### Best Handled Directly on Antigravity
- **Upfront & closing orchestration:** requirement clarification, broad codebase/doc discovery, architecture & module boundaries, finalized interfaces/contracts, `git diff` review, integration verification, and concise user reporting.
- **Tiny / immediate edits:** quick typos, minor config/env/doc tweaks, trivial single-spot fixes (`<= ~30` lines), or small post-delegation polish (`<= 30` lines, missing imports, minor lint/type adjustments) where spinning up Codex adds latency without benefit.

### Best Delegated to Codex CLI
1. **Substantive feature implementation & multi-file edits** once target files and contracts are clear.
2. **Core business logic & refactors** (state machines, domain engines, multi-module restructuring).
3. **Algorithms, concurrency, systems code, and test suites** (unit/integration tests alongside implementation).
4. **Explicit user instruction** (e.g., "delegate this to Codex" / "交给 Codex 实现") — Antigravity still prepares a clear, localized Task Brief first.

## 2. Compact Task Brief (`.lean_codex_task.md`)

Write or overwrite `.lean_codex_task.md` in the workspace root so Codex starts coding immediately without wasting tokens scanning unrelated files.
- **Avoid bloat:** Do not paste chain-of-thought, chat history, background stories, rejected alternatives, or full-file dumps.
- **Budget:** Keep concise (`<= 150` lines / ~1500 tokens); anchor snippets limited to 5–20 local lines around edit points.

```markdown
## Goal
- <1-3 concrete acceptance bullets>

## Target Files & Exact Edits
- `<rel/path>:<line or symbol>`: <clear change 1>
- `<rel/path>:<line or symbol>`: <clear change 2>

## Contracts & Edge Cases
- Signatures / I/O types: <finalized contracts>
- Edge cases & error handling: <key invariants>

## Anchor Snippets
- Minimal 5-20 line snippets around edit points so Codex does not scan the repo

## Do Not Touch
- Out-of-scope modules, public APIs, and architecture boundaries

## Verify
- <Single narrow verification command; e.g. targeted test file or typecheck>
```

## 3. Batched Lean Execution

- **Ask before launching (Codex model selection):** If the user did not explicitly specify a Codex model in the current turn, **ask the user which Codex model to use before launching** (you may offer available slugs from their local Codex config/catalog plus "use `~/.codex/config.toml` default", and optionally confirm `low` vs `medium` effort). If the user already specified a model, launch directly with `--model <slug>`.

Batch related edits for the current task into **one** `.lean_codex_task.md` call rather than many fragmented tiny invocations:

```bash
node "$HOME/.gemini/skills/agy-to-codex/scripts/codex-lean-exec.mjs" \
  --model <user-selected-model> \
  --effort low \
  --task-file .lean_codex_task.md
```

- **Effort tier:** Use `low` for well-specified feature edits and routine refactors; use `--effort medium` for complex core logic, algorithms/concurrency, or deep multi-file refactors. Reserve `high`/`xhigh`/`max` for explicit user requests.
- **Model & optional overrides:** Pass `--model <slug>` with the user's chosen model (omit `--model` only if the user chooses `~/.codex/config.toml` default); pass `--keep-mcp <name>` (e.g. `context7`) only if an external docs lookup is needed.
- **Direct CLI fallback (if launcher is absent):**
  ```bash
  codex exec --ephemeral -s workspace-write \
    --disable memories --disable plugins --disable apps --disable browser_use \
    -c 'memories.use_memories=false' -c 'memories.generate_memories=false' \
    -m <user-selected-model> \
    -c model_reasoning_effort="low" \
    "Read ONLY .lean_codex_task.md and apply the exact edits specified. Do not scan unrelated files. Run only Verify (at most 1 fix attempt), then summarize modified files and result in 3-6 lines."
  ```
- **No tight polling:** Wait cleanly for process exit; never poll terminal/log state in a tight loop.

## 4. Diff Review, Retry Cap (`<= 1`), and Cleanup

1. After Codex exits, inspect `git status` and `git diff`, then run verification on Antigravity.
2. **Hard retry cap = 1:** Fix `<= 30`-line deviations locally instead of re-launching Codex. If substantial logic drifted, replace `.lean_codex_task.md` with a minimal delta brief and re-run **at most once**; if still failing, finish directly on Antigravity or report the blocker.
3. Delete `.lean_codex_task.md` once verified and report concisely to the user.
