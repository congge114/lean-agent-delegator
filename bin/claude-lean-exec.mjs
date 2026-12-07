#!/usr/bin/env node
/**
 * claude-lean-exec.mjs
 *
 * Portable, zero-dependency launcher for headless Claude Code (`claude -p`) tuned for
 * High-Orchestrator / Low-Claude quota allocation:
 *   - `-p` (headless print mode)
 *   - `--no-session-persistence` by default (no transcript saved to disk)
 *   - `--strict-mcp-config` by default (skips user/project/plugin MCP tool schema bloat)
 *   - `--permission-mode acceptEdits` (or `plan` for read-only)
 *   - `--max-turns 8` hard ceiling against runaway tool loops
 *   - `--effort low` by default (escalate to `medium` only for hard tasks)
 *   - `--append-system-prompt` injects strict Lean Worker boundaries without modifying ~/.claude/CLAUDE.md
 *   - Built-in anti-recursion guard via `LEAN_DELEGATOR_DEPTH`
 */

import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAFE_EFFORT_RE = /^[A-Za-z0-9_-]{1,32}$/;
const SAFE_MODEL_RE = /^[A-Za-z0-9._:/-]{1,128}$/;
const ALLOWED_PERMISSIONS = new Set(['default', 'acceptEdits', 'plan', 'auto', 'dontAsk', 'bypassPermissions']);

export const LEAN_CLAUDE_WORKER_SYSTEM_PROMPT = [
  'LEAN WORKER MODE: You are executing a bounded Task Brief from an orchestrator agent.',
  'Read ONLY the exact files and line ranges named in the Task Brief; do NOT explore unrelated directories or refactor out-of-scope modules.',
  'Do NOT delegate to another AI CLI agent.',
  'Run only the single narrow verification command specified under Verify; if it fails, make at most 1 targeted fix attempt, then stop and report the error summary.',
  'Keep your final response to 3-6 concise bullet lines listing modified files and verification status only.'
].join(' ');

export function buildDefaultPrompt(taskFile = '.lean_claude_task.md') {
  return `Read ONLY ${taskFile} in the current directory and implement every exact edit specified there. Follow its Contracts, Do Not Touch, and Verify sections strictly, then report modified files and verification results in 3-6 concise lines.`;
}

export function assertNotNested({ allowNested = false, env = process.env } = {}) {
  const depth = Number(env?.LEAN_DELEGATOR_DEPTH || 0);
  if (!allowNested && Number.isFinite(depth) && depth >= 1) {
    throw new Error(
      `Refusing nested delegation (LEAN_DELEGATOR_DEPTH=${depth}) to prevent agent ping-pong loops. Pass --allow-nested to override.`
    );
  }
}

export function buildClaudeExecArgs({
  taskFile = '.lean_claude_task.md',
  prompt = '',
  model = '',
  effort = 'low',
  permissionMode = 'acceptEdits',
  maxTurns = 8,
  allowedTools = [],
  mcpConfig = '',
  strictMcp = true,
  persistSession = false,
  fullRuntime = false,
  appendSystemPrompt = LEAN_CLAUDE_WORKER_SYSTEM_PROMPT,
  env = process.env
} = {}) {
  if (!ALLOWED_PERMISSIONS.has(permissionMode)) {
    throw new Error(`Unsupported --permission-mode value: ${permissionMode}`);
  }
  const cleanEffort = String(effort || '').trim();
  if (cleanEffort && !SAFE_EFFORT_RE.test(cleanEffort)) {
    throw new Error(`Invalid --effort value: ${cleanEffort}`);
  }
  const cleanModel = String(model || '').trim();
  if (cleanModel && !SAFE_MODEL_RE.test(cleanModel)) {
    throw new Error(`Invalid --model value: ${cleanModel}`);
  }
  const turns = Number(maxTurns);
  if (!Number.isInteger(turns) || turns < 2 || turns > 32) {
    throw new Error(`--max-turns must be an integer between 2 and 32 (got ${maxTurns})`);
  }

  const useFullRuntime = Boolean(fullRuntime || env?.LEAN_CLAUDE_FULL_RUNTIME === '1');
  const finalPrompt = String(prompt || '').trim() || buildDefaultPrompt(taskFile);

  const args = ['-p', finalPrompt, '--permission-mode', permissionMode, '--max-turns', String(turns)];

  if (!persistSession) {
    args.push('--no-session-persistence');
  }
  if (!useFullRuntime && strictMcp) {
    args.push('--strict-mcp-config');
    if (String(mcpConfig || '').trim()) {
      args.push('--mcp-config', String(mcpConfig).trim());
    }
  } else if (String(mcpConfig || '').trim()) {
    args.push('--mcp-config', String(mcpConfig).trim());
  }

  if (cleanModel) {
    args.push('--model', cleanModel);
  }
  if (cleanEffort) {
    args.push('--effort', cleanEffort);
  }

  const tools = (Array.isArray(allowedTools) ? allowedTools : [allowedTools])
    .map(t => String(t || '').trim())
    .filter(Boolean);
  for (const tool of tools) {
    args.push('--allowedTools', tool);
  }

  if (String(appendSystemPrompt || '').trim()) {
    args.push('--append-system-prompt', String(appendSystemPrompt).trim());
  }

  return { args };
}

export function parseCliArgs(argv, env = process.env) {
  const opts = {
    taskFile: '.lean_claude_task.md',
    prompt: '',
    cwd: process.cwd(),
    model: (env?.LEAN_CLAUDE_MODEL || '').trim(),
    effort: (env?.LEAN_CLAUDE_EFFORT || 'low').trim(),
    permissionMode: 'acceptEdits',
    maxTurns: Number(env?.LEAN_CLAUDE_MAX_TURNS || 8),
    allowedTools: [],
    mcpConfig: '',
    strictMcp: true,
    persistSession: false,
    fullRuntime: env?.LEAN_CLAUDE_FULL_RUNTIME === '1',
    claudeBin: (env?.CLAUDE_BIN || 'claude').trim() || 'claude',
    allowNested: false,
    dryRun: false,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--keep-session') opts.persistSession = true;
    else if (arg === '--full-runtime') opts.fullRuntime = true;
    else if (arg === '--allow-nested') opts.allowNested = true;
    else if (arg === '--task-file' || arg === '-f') opts.taskFile = next();
    else if (arg === '--prompt' || arg === '-p') opts.prompt = next();
    else if (arg === '--cwd' || arg === '-C') opts.cwd = next();
    else if (arg === '--model' || arg === '-m') opts.model = next();
    else if (arg === '--effort' || arg === '-e') opts.effort = next();
    else if (arg === '--permission-mode') opts.permissionMode = next();
    else if (arg === '--max-turns') opts.maxTurns = Number(next());
    else if (arg === '--allowed-tool') opts.allowedTools.push(next());
    else if (arg === '--mcp-config') opts.mcpConfig = next();
    else if (arg === '--claude-bin') opts.claudeBin = next();
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`claude-lean-exec.mjs — Low-overhead headless Claude Code CLI launcher

Usage:
  node claude-lean-exec.mjs [options]

Options:
  -f, --task-file <path>      Task Brief path relative to cwd (default: .lean_claude_task.md)
  -p, --prompt <text>         Custom prompt (overrides default task-file prompt)
  -C, --cwd <dir>             Workspace root directory (default: current directory)
  -m, --model <name>          Claude model alias/slug (default: $LEAN_CLAUDE_MODEL or CLI default)
  -e, --effort <level>        Reasoning effort (default: $LEAN_CLAUDE_EFFORT or "low")
      --permission-mode <m>   default | acceptEdits | plan | auto | dontAsk (default: acceptEdits)
      --max-turns <n>         Hard cap on agent tool turns, 2..32 (default: 8)
      --allowed-tool <spec>   Pre-approve a narrow tool (repeatable, e.g. "Bash(npm test *)")
      --mcp-config <path>     Optional explicit MCP config JSON (used with --strict-mcp-config)
      --keep-session          Persist Claude session transcript on disk
      --full-runtime          Do not pass --strict-mcp-config (inherit all local MCPs)
      --allow-nested          Bypass LEAN_DELEGATOR_DEPTH anti-recursion check
      --claude-bin <path>     Claude CLI binary path (default: $CLAUDE_BIN or "claude")
      --dry-run               Print resolved command arguments without invoking Claude Code
  -h, --help                  Show this help`);
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
  }
}

if (isMainModule()) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      printHelp();
      process.exit(0);
    }

    assertNotNested({ allowNested: opts.allowNested });

    const resolvedCwd = resolve(opts.cwd);
    const taskPath = isAbsolute(opts.taskFile) ? opts.taskFile : join(resolvedCwd, opts.taskFile);
    if (!opts.dryRun && !opts.prompt && !existsSync(taskPath)) {
      console.error(`[claude-lean-exec] Task file not found: ${taskPath}`);
      process.exit(2);
    }

    const { args } = buildClaudeExecArgs({
      taskFile: opts.taskFile,
      prompt: opts.prompt,
      model: opts.model,
      effort: opts.effort,
      permissionMode: opts.permissionMode,
      maxTurns: opts.maxTurns,
      allowedTools: opts.allowedTools,
      mcpConfig: opts.mcpConfig,
      strictMcp: opts.strictMcp,
      persistSession: opts.persistSession,
      fullRuntime: opts.fullRuntime
    });

    if (opts.dryRun) {
      console.log(JSON.stringify({
        bin: opts.claudeBin,
        cwd: resolvedCwd,
        args
      }, null, 2));
      process.exit(0);
    }

    const nextDepth = String((Number(process.env.LEAN_DELEGATOR_DEPTH) || 0) + 1);
    const res = spawnSync(opts.claudeBin, args, {
      cwd: resolvedCwd,
      env: { ...process.env, LEAN_DELEGATOR_DEPTH: nextDepth },
      stdio: 'inherit',
      shell: false
    });
    if (res.error) {
      console.error(`[claude-lean-exec] Failed to spawn ${opts.claudeBin}: ${res.error.message}`);
      process.exit(1);
    }
    process.exit(typeof res.status === 'number' ? res.status : 1);
  } catch (err) {
    console.error(`[claude-lean-exec] ${err.message}`);
    process.exit(1);
  }
}
