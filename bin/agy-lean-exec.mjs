#!/usr/bin/env node
/**
 * agy-lean-exec.mjs
 *
 * Portable, zero-dependency launcher for headless Antigravity CLI (`agy --print`) tuned for
 * High-Orchestrator / Low-AGY quota allocation:
 *   - `--print` (single non-interactive turn)
 *   - `--disable-slash-commands` (prevents accidental skill/command expansion in worker mode)
 *   - `--mode accept-edits` (or `plan` for read-only analysis/review)
 *   - `--sandbox` enabled by default
 *   - `--effort low` by default (escalate to `medium` for deep cross-repo synthesis)
 *   - `--print-timeout 15m` bounded execution ceiling
 *   - Built-in anti-recursion guard via `LEAN_DELEGATOR_DEPTH`
 */

import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAFE_EFFORT_RE = /^(?:low|medium|high|xhigh|max)$/;
const SAFE_MODEL_RE = /^[A-Za-z0-9._:/-]{1,128}$/;
const SAFE_TIMEOUT_RE = /^\d+(?:ms|s|m|h)$/;
const ALLOWED_MODES = new Set(['plan', 'accept-edits', 'auto']);

export function buildDefaultPrompt(taskFile = '.lean_agy_task.md') {
  return [
    `Read ONLY ${taskFile} in the current workspace and complete its bounded objective.`,
    'Do NOT delegate to another AI CLI agent or touch files outside the Task Brief.',
    'If code edits are requested, run only the single verification command under Verify (at most 1 fix attempt on failure, then stop).',
    'Respond in 3-8 concise bullet lines with exact file paths, findings/changes, and verification status.'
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

export function buildAgyExecArgs({
  taskFile = '.lean_agy_task.md',
  prompt = '',
  model = '',
  effort = 'low',
  mode = 'accept-edits',
  sandbox = true,
  disableSlashCommands = true,
  printTimeout = '15m',
  addDirs = []
} = {}) {
  if (!ALLOWED_MODES.has(mode)) {
    throw new Error(`Unsupported --mode value: ${mode}`);
  }
  const cleanEffort = String(effort || '').trim();
  if (cleanEffort && !SAFE_EFFORT_RE.test(cleanEffort)) {
    throw new Error(`Invalid --effort value: ${cleanEffort} (expected low|medium|high|xhigh|max)`);
  }
  const cleanModel = String(model || '').trim();
  if (cleanModel && !SAFE_MODEL_RE.test(cleanModel)) {
    throw new Error(`Invalid --model value: ${cleanModel}`);
  }
  const cleanTimeout = String(printTimeout || '').trim();
  if (cleanTimeout && !SAFE_TIMEOUT_RE.test(cleanTimeout)) {
    throw new Error(`Invalid --print-timeout value: ${cleanTimeout} (e.g. 15m, 300s)`);
  }

  const args = ['--print', '--mode', mode];
  if (sandbox) args.push('--sandbox');
  if (disableSlashCommands) args.push('--disable-slash-commands');
  if (cleanModel) args.push('--model', cleanModel);
  if (cleanEffort) args.push('--effort', cleanEffort);
  if (cleanTimeout) args.push('--print-timeout', cleanTimeout);

  for (const dir of (Array.isArray(addDirs) ? addDirs : [addDirs])) {
    const cleanDir = String(dir || '').trim();
    if (cleanDir) args.push('--add-dir', resolve(cleanDir));
  }

  const finalPrompt = String(prompt || '').trim() || buildDefaultPrompt(taskFile);
  args.push(finalPrompt);
  return { args };
}

export function parseCliArgs(argv, env = process.env) {
  const opts = {
    taskFile: '.lean_agy_task.md',
    prompt: '',
    cwd: process.cwd(),
    model: (env?.LEAN_AGY_MODEL || '').trim(),
    effort: (env?.LEAN_AGY_EFFORT || 'low').trim(),
    mode: 'accept-edits',
    sandbox: true,
    disableSlashCommands: true,
    printTimeout: (env?.LEAN_AGY_TIMEOUT || '15m').trim(),
    addDirs: [],
    agyBin: (env?.AGY_BIN || 'agy').trim() || 'agy',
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
    else if (arg === '--no-sandbox') opts.sandbox = false;
    else if (arg === '--enable-slash-commands') opts.disableSlashCommands = false;
    else if (arg === '--allow-nested') opts.allowNested = true;
    else if (arg === '--task-file' || arg === '-f') opts.taskFile = next();
    else if (arg === '--prompt' || arg === '-p') opts.prompt = next();
    else if (arg === '--cwd' || arg === '-C') opts.cwd = next();
    else if (arg === '--model' || arg === '-m') opts.model = next();
    else if (arg === '--effort' || arg === '-e') opts.effort = next();
    else if (arg === '--mode') opts.mode = next();
    else if (arg === '--print-timeout') opts.printTimeout = next();
    else if (arg === '--add-dir') opts.addDirs.push(next());
    else if (arg === '--agy-bin') opts.agyBin = next();
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`agy-lean-exec.mjs — Low-overhead headless Antigravity CLI launcher

Usage:
  node agy-lean-exec.mjs [options]

Options:
  -f, --task-file <path>      Task Brief path relative to cwd (default: .lean_agy_task.md)
  -p, --prompt <text>         Custom prompt (overrides default task-file prompt)
  -C, --cwd <dir>             Workspace root directory (default: current directory)
  -m, --model <name>          Antigravity model slug (default: $LEAN_AGY_MODEL or CLI default)
  -e, --effort <level>        low | medium | high | xhigh | max (default: $LEAN_AGY_EFFORT or "low")
      --mode <mode>           plan | accept-edits | auto (default: accept-edits)
      --print-timeout <dur>   Execution timeout (default: 15m)
      --add-dir <dir>         Additional readable workspace directory (repeatable)
      --no-sandbox            Disable --sandbox flag
      --enable-slash-commands Do not pass --disable-slash-commands
      --allow-nested          Bypass LEAN_DELEGATOR_DEPTH anti-recursion check
      --agy-bin <path>        Antigravity CLI binary path (default: $AGY_BIN or "agy")
      --dry-run               Print resolved command arguments without invoking agy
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
      console.error(`[agy-lean-exec] Task file not found: ${taskPath}`);
      process.exit(2);
    }

    const { args } = buildAgyExecArgs({
      taskFile: opts.taskFile,
      prompt: opts.prompt,
      model: opts.model,
      effort: opts.effort,
      mode: opts.mode,
      sandbox: opts.sandbox,
      disableSlashCommands: opts.disableSlashCommands,
      printTimeout: opts.printTimeout,
      addDirs: opts.addDirs
    });

    if (opts.dryRun) {
      console.log(JSON.stringify({
        bin: opts.agyBin,
        cwd: resolvedCwd,
        args
      }, null, 2));
      process.exit(0);
    }

    const nextDepth = String((Number(process.env.LEAN_DELEGATOR_DEPTH) || 0) + 1);
    const res = spawnSync(opts.agyBin, args, {
      cwd: resolvedCwd,
      env: { ...process.env, LEAN_DELEGATOR_DEPTH: nextDepth },
      stdio: 'inherit',
      shell: false
    });
    if (res.error) {
      console.error(`[agy-lean-exec] Failed to spawn ${opts.agyBin}: ${res.error.message}`);
      process.exit(1);
    }
    process.exit(typeof res.status === 'number' ? res.status : 1);
  } catch (err) {
    console.error(`[agy-lean-exec] ${err.message}`);
    process.exit(1);
  }
}
