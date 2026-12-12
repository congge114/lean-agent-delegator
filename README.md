# lean-agent-delegator

**English** | [简体中文](README.zh-CN.md)

A **balanced, low-overhead** multi-agent delegation skill suite for **Antigravity (`agy`) ↔ Claude Code (`claude`) ↔ OpenAI Codex (`codex`)**.

Divide work **rationally by each agent's strengths** — without burning quota on vague repo scanning, bloated MCP tool schemas, fragmented micro-calls, or recursive loops. Every pair combines clear role division with a compact `<= 150`-line Task Brief, stripped runtime overhead, interactive Codex model confirmation before launch, hard retry caps, and built-in anti-recursion protection.

---

## Full 6-Pair Delegation Matrix

| Skill | Orchestrator (Lead) | Worker CLI (Lean Execution) | Best Delegated For | Native Install Dir |
| --- | --- | --- | --- | --- |
| [`agy-to-codex`](skills/agy-to-codex/SKILL.md) | **Antigravity** | `codex` (`codex-lean-exec.mjs`) | Substantive feature coding, multi-file edits/refactors, core business logic, algorithms/concurrency, test suites | `~/.gemini/skills/agy-to-codex/` |
| [`agy-to-claude`](skills/agy-to-claude/SKILL.md) | **Antigravity** | `claude` (`claude-lean-exec.mjs`) | Feature coding, idiomatic multi-file refactors, frontend/UI architecture, multi-layer debugging, second-opinion reviews | `~/.gemini/skills/agy-to-claude/` |
| [`claude-to-codex`](skills/claude-to-codex/SKILL.md) | **Claude Code** | `codex` (`codex-lean-exec.mjs`) | Heavy algorithms/systems/concurrency, deterministic multi-file core rewrites | `~/.claude/skills/claude-to-codex/` |
| [`claude-to-agy`](skills/claude-to-agy/SKILL.md) | **Claude Code** | `agy` (`agy-lean-exec.mjs`) | Huge-context cross-repo synthesis, large architecture audits, independent second-opinion reviews | `~/.claude/skills/claude-to-agy/` |
| [`codex-to-claude`](skills/codex-to-claude/SKILL.md) | **Codex** | `claude` (`claude-lean-exec.mjs`) | Frontend/UI architecture & polish, nuanced idiomatic refactors, high-stakes code reviews | `~/.codex/skills/codex-to-claude/` |
| [`codex-to-agy`](skills/codex-to-agy/SKILL.md) | **Codex** | `agy` (`agy-lean-exec.mjs`) | Large-context repo/doc synthesis, architecture/release diff reviews, bounded implementation slices | `~/.codex/skills/codex-to-agy/` |

---

## How Each Lean Launcher Cuts Hidden Token Overhead

| Worker CLI | Launcher | Lean Runtime Optimizations |
| --- | --- | --- |
| **Codex CLI** (`codex exec`) | [`bin/codex-lean-exec.mjs`](bin/codex-lean-exec.mjs) | `--ephemeral`, `-s workspace-write` (replaces deprecated `--full-auto`), disables `memories`/`plugins`/`apps`/`browser_use`, **dynamically inspects `$CODEX_HOME/config.toml`** to disable only MCP servers that actually exist on your machine, defaults reasoning effort to `low` |
| **Claude Code** (`claude -p`) | [`bin/claude-lean-exec.mjs`](bin/claude-lean-exec.mjs) | `-p` headless mode, `--no-session-persistence`, `--strict-mcp-config` (blocks user/project/plugin MCP schema bloat), `--permission-mode acceptEdits`, `--max-turns 8`, `--effort low`, injects Lean Worker boundaries via `--append-system-prompt` (never overwrites your `~/.claude/CLAUDE.md`) |
| **Antigravity CLI** (`agy --print`) | [`bin/agy-lean-exec.mjs`](bin/agy-lean-exec.mjs) | `--print`, `--disable-slash-commands`, `--mode accept-edits` (or `plan` for read-only audits), `--sandbox`, `--effort low`, `--print-timeout 15m` |

### Built-in Anti-Recursion Guard (`LEAN_DELEGATOR_DEPTH`)
Installing symmetric pairs (e.g. `agy-to-codex` + `codex-to-agy`, `agy-to-claude` + `claude-to-agy`, or `claude-to-codex` + `codex-to-claude`) is completely safe:
- Every launcher sets `LEAN_DELEGATOR_DEPTH=1` in the worker process environment.
- If a worker attempts to invoke another delegator launcher, it **refuses immediately** before spawning a nested agent (preventing ping-pong quota burn). Pass `--allow-nested` only if you explicitly want nested delegation.

---

## Core Design Principles Shared by All 6 Skills

1. **Balanced Strengths-Based Routing:** Let each host handle what it excels at — upfront discovery/planning, tiny quick tweaks (`<= ~30` lines), and final review stay on the orchestrator, while substantive coding, UI work, algorithms, tests, or large-context audits are delegated cleanly to the best-fit worker.
2. **Ask Before Launching Codex:** Codex-delegating skills ask which Codex model you want before launching unless you already specified one in your message.
3. **Compact 6-Section Task Brief (`<= 150` lines):** Goal, Target Files & Exact Edits, Contracts & Edge Cases, 5–20 line Anchor Snippets, Do Not Touch, and 1 narrow Verify command. Never dump chain-of-thought or chat history.
4. **Single Batched Call & Hard Retry Cap (`<= 1`):** Consolidate related edits into one call; fix `<= 30`-line post-delegation deviations locally on the orchestrator instead of re-invoking the worker; allow at most 1 delta retry for major drift.

---

## Quick Start

Requirements: Node.js `>= 20` and whichever agent CLIs (`agy`, `claude`, `codex`) you use.

```bash
# List all 6 skills
node scripts/install.mjs --list

# Install only the pairs you want (recommended)
node scripts/install.mjs --skills codex-to-agy,codex-to-claude,agy-to-claude

# Or install all skills for one orchestrator host (agy | claude | codex)
node scripts/install.mjs --for agy
node scripts/install.mjs --for codex
node scripts/install.mjs --for claude

# Or install the complete 6-pair matrix (+ optional ~/.codex/AGENTS.md Lean Worker discipline)
node scripts/install.mjs --all --with-codex-agents
```

Preview without writing files:
```bash
node scripts/install.mjs --all --dry-run
```

Start a new session (or restart your agent host) so updated skill descriptions are loaded.

### Dry-Run Any Launcher (Zero API Spend)

```bash
node bin/codex-lean-exec.mjs --dry-run
node bin/claude-lean-exec.mjs --dry-run
node bin/agy-lean-exec.mjs --dry-run
```

### Environment Variable Overrides

| Variable | Effect |
| --- | --- |
| `LEAN_CODEX_MODEL` / `LEAN_CLAUDE_MODEL` / `LEAN_AGY_MODEL` | Default model slug/alias for each worker (omitted -> inherits CLI default) |
| `LEAN_CODEX_EFFORT` / `LEAN_CLAUDE_EFFORT` / `LEAN_AGY_EFFORT` | Default reasoning effort (`low`) |
| `LEAN_CLAUDE_MAX_TURNS` | Default Claude Code `--max-turns` ceiling (`8`) |
| `LEAN_CODEX_FULL_RUNTIME=1` / `LEAN_CLAUDE_FULL_RUNTIME=1` | Escape hatch to keep full local MCPs/plugins enabled |

---

## Uninstall & Exact Rollback

Every first-time installation backs up any pre-existing `SKILL.md` / `~/.codex/AGENTS.md` under `~/.lean-agent-delegator/backups/`. Restore cleanly anytime:

```bash
# Uninstall specific skills
node scripts/uninstall.mjs --skills codex-to-agy,codex-to-claude

# Uninstall everything and restore original pre-install files
node scripts/uninstall.mjs --all
```

---

## Offline Verification (0 API Cost)

```bash
node scripts/smoke-test.mjs
```

---

## License

MIT — see [LICENSE](LICENSE).
