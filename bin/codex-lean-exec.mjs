#!/usr/bin/env node
/**
 * codex-lean-exec.mjs
 *
 * Portable, zero-dependency launcher for headless `codex exec` tuned for
 * High-Orchestrator / Low-Codex quota allocation:
 *   - `--ephemeral` by default (no disk rollout persistence)
 *   - `-s workspace-write` (replaces legacy `--full-auto`)
 *   - Disables high-overhead background features (`memories`, `plugins`, `apps`, `browser_use`)
 *   - Dynamically inspects `$CODEX_HOME/config.toml` and disables ONLY MCP servers
 *     that actually exist on this machine (avoids invalid transport errors)
 *   - Defaults reasoning effort to `low` (override with `--effort medium` for hard tasks)
 *   - Built-in anti-recursion guard via `LEAN_DELEGATOR_DEPTH`
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAFE_IDENT_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SAFE_EFFORT_RE = /^[A-Za-z0-9_-]{1,32}$/;
const SAFE_MODEL_RE = /^[A-Za-z0-9._:/-]{1,128}$/;
const ALLOWED_SANDBOXES = new Set(['read-only', 'workspace-write', 'danger-full-access']);

export function resolveCodexHome({ codexHome = '', home = homedir(), env = process.env } = {}) {
  const raw = (codexHome || env?.CODEX_HOME || '').trim();
  if (raw) return resolve(raw);
  return join(home, '.codex');
}

export function readConfiguredMcpServers({
  codexHome = '',
  home = homedir(),
  env = process.env,
  existsFn = existsSync,
  readFileFn = readFileSync
} = {}) {
  const baseDir = resolveCodexHome({ codexHome, home, env });
  const configPath = join(baseDir, 'config.toml');
  if (!existsFn(configPath)) return [];

  let content = '';
  try {
    content = String(readFileFn(configPath, 'utf8') || '');
  } catch {
    return [];
  }

  const names = new Set();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    const match = /^\[mcp_servers\.([A-Za-z0-9_-]+)\]$/.exec(line);
    if (match && SAFE_IDENT_RE.test(match[1])) {
      names.add(match[1]);
    }
  }
  return [...names];
}

export function buildDefaultPrompt(taskFile = '.lean_codex_task.md') {
  return [
    `Read ONLY ${taskFile} in the current workspace and apply the exact edits specified there.`,
    'Do NOT scan the entire repository, read unrelated files, or refactor out-of-scope modules.',
    'Do NOT delegate to any other AI CLI agent.',
    'After editing, run ONLY the single verification command listed under Verify (at most 1 targeted self-fix attempt on failure, then stop and report the error summary).',
    'Respond in 3-6 concise bullet lines listing modified files and verification status only.'
  ].join(' ');
}

export function assertNotNested({ allowNested = false, env = process.env } = {}) {
  const depth = Number(env?.LEAN_DELEGATOR_DEPTH || 0);
  if (!allowNested && Number.isFinite(depth) && depth >= 1) {
    throw new Error(
      `Refusing nested delegation (LEAN_DELEGATOR_DEPTH=${depth}) to prevent agent ping-pong loops. Pass --allow-nested to override.`
    );
  }
}

export function buildCodexExecArgs({
  taskFile = '.lean_codex_task.md',
  prompt = '',
  cwd = process.cwd(),
  model = '',
  effort = 'low',
  sandbox = 'workspace-write',
  ephemeral = true,
  fullRuntime = false,
  keepMcp = [],
  codexHome = '',
  home = homedir(),
  env = process.env,
  existsFn = existsSync,
  readFileFn = readFileSync
} = {}) {
  if (!ALLOWED_SANDBOXES.has(sandbox)) {
    throw new Error(`Unsupported --sandbox value: ${sandbox}`);
  }
  const cleanEffort = String(effort || '').trim();
  if (cleanEffort && !SAFE_EFFORT_RE.test(cleanEffort)) {
    throw new Error(`Invalid --effort value: ${cleanEffort}`);
  }
  const cleanModel = String(model || '').trim();
  if (cleanModel && !SAFE_MODEL_RE.test(cleanModel)) {
    throw new Error(`Invalid --model value: ${cleanModel}`);
  }

  const keepSet = new Set(
    (Array.isArray(keepMcp) ? keepMcp : [keepMcp])
      .flatMap(v => String(v || '').split(','))
      .map(s => s.trim())
      .filter(Boolean)
  );

  const useFullRuntime = Boolean(fullRuntime || env?.LEAN_CODEX_FULL_RUNTIME === '1' || env?.AGY_CODEX_FULL_RUNTIME === '1');
  const configuredMcp = useFullRuntime
    ? []
    : readConfiguredMcpServers({ codexHome, home, env, existsFn, readFileFn });
  const mcpToDisable = configuredMcp.filter(name => !keepSet.has(name));

  const args = ['exec'];
  if (ephemeral) args.push('--ephemeral');
  args.push('-C', resolve(cwd), '-s', sandbox);

  if (!useFullRuntime) {
    args.push(
      '--disable', 'memories',
      '--disable', 'plugins',
      '--disable', 'apps',
      '--disable', 'browser_use',
      '-c', 'memories.use_memories=false',
      '-c', 'memories.generate_memories=false',
      ...mcpToDisable.flatMap(name => ['-c', `mcp_servers.${name}.enabled=false`])
    );
  }

  if (cleanModel) {
    args.push('-m', cleanModel);
  }
  if (cleanEffort) {
    args.push('-c', `model_reasoning_effort="${cleanEffort}"`);
  }

  const finalPrompt = String(prompt || '').trim() || buildDefaultPrompt(taskFile);
  args.push(finalPrompt);
  return { args, mcpDisabled: mcpToDisable, mcpKept: configuredMcp.filter(n => keepSet.has(n)) };
}

export function parseCliArgs(argv, env = process.env) {
  const opts = {
    taskFile: '.lean_codex_task.md',
    prompt: '',
    cwd: process.cwd(),
    model: (env?.LEAN_CODEX_MODEL || env?.AGY_CODEX_MODEL || '').trim(),
    effort: (env?.LEAN_CODEX_EFFORT || env?.AGY_CODEX_EFFORT || 'low').trim(),
    sandbox: 'workspace-write',
    ephemeral: true,
    fullRuntime: env?.LEAN_CODEX_FULL_RUNTIME === '1' || env?.AGY_CODEX_FULL_RUNTIME === '1',
    keepMcp: [],
    codexBin: (env?.CODEX_BIN || 'codex').trim() || 'codex',
    codexHome: '',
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
    else if (arg === '--keep-session') opts.ephemeral = false;
    else if (arg === '--full-runtime') opts.fullRuntime = true;
    else if (arg === '--allow-nested') opts.allowNested = true;
    else if (arg === '--task-file' || arg === '-f') opts.taskFile = next();
    else if (arg === '--prompt' || arg === '-p') opts.prompt = next();
    else if (arg === '--cwd' || arg === '-C') opts.cwd = next();
    else if (arg === '--model' || arg === '-m') opts.model = next();
    else if (arg === '--effort' || arg === '-e') opts.effort = next();
    else if (arg === '--sandbox' || arg === '-s') opts.sandbox = next();
    else if (arg === '--keep-mcp') opts.keepMcp.push(next());
    else if (arg === '--codex-bin') opts.codexBin = next();
    else if (arg === '--codex-home') opts.codexHome = next();
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`codex-lean-exec.mjs — Low-overhead headless Codex CLI launcher

Usage:
  node codex-lean-exec.mjs [options]

Options:
  -f, --task-file <path>   Task Brief path relative to cwd (default: .lean_codex_task.md)
  -p, --prompt <text>      Custom prompt (overrides default task-file prompt)
  -C, --cwd <dir>          Workspace root directory (default: current directory)
  -m, --model <slug>       Codex model slug (default: $LEAN_CODEX_MODEL or config.toml default)
  -e, --effort <level>     Reasoning effort (default: $LEAN_CODEX_EFFORT or "low")
  -s, --sandbox <mode>     read-only | workspace-write | danger-full-access (default: workspace-write)
      --keep-mcp <name>    Keep a configured MCP server enabled (repeatable or comma-separated)
      --keep-session       Persist rollout session file (disables --ephemeral)
      --full-runtime       Keep memories/plugins/apps/browser_use/MCP servers enabled
      --allow-nested       Bypass LEAN_DELEGATOR_DEPTH anti-recursion check
      --codex-bin <path>   Codex CLI binary path (default: $CODEX_BIN or "codex")
      --codex-home <dir>   Override $CODEX_HOME for config.toml inspection
      --dry-run            Print resolved command arguments without invoking Codex
  -h, --help               Show this help`);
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
      console.error(`[codex-lean-exec] Task file not found: ${taskPath}`);
      process.exit(2);
    }

    const { args, mcpDisabled, mcpKept } = buildCodexExecArgs({
      taskFile: opts.taskFile,
      prompt: opts.prompt,
      cwd: resolvedCwd,
      model: opts.model,
      effort: opts.effort,
      sandbox: opts.sandbox,
      ephemeral: opts.ephemeral,
      fullRuntime: opts.fullRuntime,
      keepMcp: opts.keepMcp,
      codexHome: opts.codexHome
    });

    if (opts.dryRun) {
      console.log(JSON.stringify({
        bin: opts.codexBin,
        cwd: resolvedCwd,
        mcpDisabled,
        mcpKept,
        args
      }, null, 2));
      process.exit(0);
    }

    const nextDepth = String((Number(process.env.LEAN_DELEGATOR_DEPTH) || 0) + 1);
    const res = spawnSync(opts.codexBin, args, {
      cwd: resolvedCwd,
      env: { ...process.env, LEAN_DELEGATOR_DEPTH: nextDepth },
      stdio: 'inherit',
      shell: false
    });
    if (res.error) {
      console.error(`[codex-lean-exec] Failed to spawn ${opts.codexBin}: ${res.error.message}`);
      process.exit(1);
    }
    process.exit(typeof res.status === 'number' ? res.status : 1);
  } catch (err) {
    console.error(`[codex-lean-exec] ${err.message}`);
    process.exit(1);
  }
}
