#!/usr/bin/env node
/**
 * install.mjs — Selective installer for lean-agent-delegator skills & lean CLI launchers.
 *
 * Installs each selected skill into its native orchestrator host directory:
 *   - Antigravity (`agy-*`)  -> ~/.gemini/skills/<skill>/ (+ ~/.gemini/config/skills/<skill> link)
 *   - Claude Code (`claude-*`) -> ~/.claude/skills/<skill>/
 *   - Codex (`codex-*`)       -> ~/.codex/skills/<skill>/
 */

import { chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

export const SKILL_CATALOG = Object.freeze([
  { id: 'agy-to-codex', host: 'agy', worker: 'codex', launcher: 'codex-lean-exec.mjs', summary: 'Antigravity (Lead) -> Codex CLI (Worker)' },
  { id: 'agy-to-claude', host: 'agy', worker: 'claude', launcher: 'claude-lean-exec.mjs', summary: 'Antigravity (Lead) -> Claude Code (Worker)' },
  { id: 'claude-to-codex', host: 'claude', worker: 'codex', launcher: 'codex-lean-exec.mjs', summary: 'Claude Code (Lead) -> Codex CLI (Worker)' },
  { id: 'claude-to-agy', host: 'claude', worker: 'agy', launcher: 'agy-lean-exec.mjs', summary: 'Claude Code (Lead) -> Antigravity CLI (Worker)' },
  { id: 'codex-to-claude', host: 'codex', worker: 'claude', launcher: 'claude-lean-exec.mjs', summary: 'Codex (Lead) -> Claude Code (Worker)' },
  { id: 'codex-to-agy', host: 'codex', worker: 'agy', launcher: 'agy-lean-exec.mjs', summary: 'Codex (Lead) -> Antigravity CLI (Worker)' }
]);

const CATALOG_BY_ID = new Map(SKILL_CATALOG.map(s => [s.id, s]));

function safeLstat(p) {
  try { return lstatSync(p); } catch { return null; }
}

export function resolveSkillInstallPaths(skill, home = homedir()) {
  const root = resolve(home);
  if (skill.host === 'agy') {
    const dir = join(root, '.gemini', 'skills', skill.id);
    return {
      dir,
      skillFile: join(dir, 'SKILL.md'),
      launcherFile: join(dir, 'scripts', skill.launcher),
      configLink: join(root, '.gemini', 'config', 'skills', skill.id)
    };
  }
  if (skill.host === 'claude') {
    const dir = join(root, '.claude', 'skills', skill.id);
    return {
      dir,
      skillFile: join(dir, 'SKILL.md'),
      launcherFile: join(dir, 'scripts', skill.launcher),
      configLink: null
    };
  }
  if (skill.host === 'codex') {
    const dir = join(root, '.codex', 'skills', skill.id);
    return {
      dir,
      skillFile: join(dir, 'SKILL.md'),
      launcherFile: join(dir, 'scripts', skill.launcher),
      configLink: null
    };
  }
  throw new Error(`Unsupported host: ${skill.host}`);
}

export function selectSkills({ all = false, skills = [], hosts = [] } = {}) {
  if (all) return [...SKILL_CATALOG];
  const ids = new Set(
    (Array.isArray(skills) ? skills : [skills])
      .flatMap(s => String(s || '').split(','))
      .map(s => s.trim())
      .filter(Boolean)
  );
  const hostSet = new Set(
    (Array.isArray(hosts) ? hosts : [hosts])
      .flatMap(s => String(s || '').split(','))
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  );
  for (const id of ids) {
    if (!CATALOG_BY_ID.has(id)) {
      throw new Error(`Unknown skill "${id}". Valid skills: ${SKILL_CATALOG.map(s => s.id).join(', ')}`);
    }
  }
  for (const h of hostSet) {
    if (!['agy', 'claude', 'codex'].includes(h)) {
      throw new Error(`Unknown host "${h}". Valid hosts: agy, claude, codex`);
    }
  }
  const chosen = SKILL_CATALOG.filter(s => ids.has(s.id) || hostSet.has(s.host));
  if (chosen.length === 0) {
    throw new Error('No skills selected. Pass --all, --skills <a,b>, or --for <agy|claude|codex>.');
  }
  return chosen;
}

export function installSkills({
  home = homedir(),
  all = false,
  skills = [],
  hosts = [],
  withCodexAgents = false,
  dryRun = false
} = {}) {
  const root = resolve(home);
  const selected = selectSkills({ all, skills, hosts });
  const backupRoot = join(root, '.lean-agent-delegator', 'backups');
  const results = [];

  for (const skill of selected) {
    const targets = resolveSkillInstallPaths(skill, root);
    const skillSrc = join(REPO_ROOT, 'skills', skill.id, 'SKILL.md');
    const launcherSrc = join(REPO_ROOT, 'bin', skill.launcher);

    if (dryRun) {
      results.push({ id: skill.id, host: skill.host, targets, dryRun: true });
      continue;
    }

    const skillBackupDir = join(backupRoot, skill.id);
    const manifestPath = join(skillBackupDir, 'manifest.json');
    if (!existsSync(manifestPath)) {
      mkdirSync(skillBackupDir, { recursive: true });
      const manifest = {
        createdAt: new Date().toISOString(),
        id: skill.id,
        host: skill.host,
        hadSkillFile: existsSync(targets.skillFile),
        hadLauncherFile: existsSync(targets.launcherFile),
        hadConfigLink: Boolean(targets.configLink && safeLstat(targets.configLink))
      };
      if (manifest.hadSkillFile) copyFileSync(targets.skillFile, join(skillBackupDir, 'SKILL.md'));
      if (manifest.hadLauncherFile) copyFileSync(targets.launcherFile, join(skillBackupDir, skill.launcher));
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 });
    }

    mkdirSync(dirname(targets.launcherFile), { recursive: true });
    copyFileSync(skillSrc, targets.skillFile);
    copyFileSync(launcherSrc, targets.launcherFile);
    try { chmodSync(targets.launcherFile, 0o755); } catch {}

    let linkMode = 'n/a';
    if (targets.configLink) {
      mkdirSync(dirname(targets.configLink), { recursive: true });
      const existing = safeLstat(targets.configLink);
      if (!existing) {
        try {
          symlinkSync(targets.dir, targets.configLink, process.platform === 'win32' ? 'junction' : 'dir');
          linkMode = 'symlink';
        } catch {
          cpSync(targets.dir, targets.configLink, { recursive: true });
          linkMode = 'copy-fallback';
        }
      } else if (!existing.isSymbolicLink()) {
        mkdirSync(join(targets.configLink, 'scripts'), { recursive: true });
        copyFileSync(skillSrc, join(targets.configLink, 'SKILL.md'));
        copyFileSync(launcherSrc, join(targets.configLink, 'scripts', skill.launcher));
        linkMode = 'synced-dir';
      } else {
        linkMode = 'existing-symlink';
      }
    }

    results.push({ id: skill.id, host: skill.host, targets, linkMode });
  }

  let codexAgentsResult = null;
  if (withCodexAgents) {
    const agentsTarget = join(root, '.codex', 'AGENTS.md');
    const agentsSrc = join(REPO_ROOT, 'worker-rules', 'CODEX_AGENTS.md');
    if (dryRun) {
      codexAgentsResult = { target: agentsTarget, dryRun: true };
    } else {
      const agentsBackupDir = join(backupRoot, '_codex-agents');
      const manifestPath = join(agentsBackupDir, 'manifest.json');
      if (!existsSync(manifestPath)) {
        mkdirSync(agentsBackupDir, { recursive: true });
        const hadAgents = existsSync(agentsTarget);
        if (hadAgents) copyFileSync(agentsTarget, join(agentsBackupDir, 'AGENTS.md'));
        writeFileSync(
          manifestPath,
          JSON.stringify({ createdAt: new Date().toISOString(), hadAgents }, null, 2) + '\n',
          { mode: 0o600 }
        );
      }
      mkdirSync(dirname(agentsTarget), { recursive: true });
      copyFileSync(agentsSrc, agentsTarget);
      codexAgentsResult = { target: agentsTarget, installed: true };
    }
  }

  return { ok: true, dryRun, home: root, installed: results, codexAgents: codexAgentsResult };
}

function printHelp() {
  console.log(`install.mjs — Install lean-agent-delegator skills & launchers

Usage:
  node scripts/install.mjs [--all | --skills a,b | --for agy|claude|codex] [options]

Options:
  --list               List all available skills and exit
  --all                Install all 6 orchestrator->worker skills
  --skills <a,b>       Comma-separated skill IDs (e.g. agy-to-claude,claude-to-codex)
  --for <host>         Install all skills for an orchestrator host: agy | claude | codex
  --with-codex-agents  Also install worker-rules/CODEX_AGENTS.md to ~/.codex/AGENTS.md
  --dry-run            Preview target paths without writing files
  --home <dir>         Override home directory (useful for sandbox testing)
  -h, --help           Show this help`);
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
  const args = process.argv.slice(2);
  let all = false;
  const skills = [];
  const hosts = [];
  let withCodexAgents = false;
  let dryRun = false;
  let home = homedir();

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help') { printHelp(); process.exit(0); }
    else if (a === '--list') {
      console.log(SKILL_CATALOG.map(s => `${s.id.padEnd(18)} ${s.summary}`).join('\n'));
      process.exit(0);
    }
    else if (a === '--all') all = true;
    else if (a === '--skills') skills.push(args[++i]);
    else if (a === '--for') hosts.push(args[++i]);
    else if (a === '--with-codex-agents') withCodexAgents = true;
    else if (a === '--dry-run') dryRun = true;
    else if (a === '--home') home = resolve(args[++i]);
    else {
      console.error(`Unknown argument: ${a}`);
      process.exit(1);
    }
  }

  try {
    const res = installSkills({ home, all, skills, hosts, withCodexAgents, dryRun });
    console.log(JSON.stringify(res, null, 2));
    if (!dryRun) {
      console.log('\nInstalled! Start a new session (or restart your agent host) to load updated skill descriptions.');
    }
  } catch (err) {
    console.error(`[install] ${err.message}`);
    process.exit(1);
  }
}
