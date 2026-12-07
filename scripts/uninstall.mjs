#!/usr/bin/env node
/**
 * uninstall.mjs — Restore pre-install backups and remove lean-agent-delegator skills.
 */

import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSkillInstallPaths, selectSkills, SKILL_CATALOG } from './install.mjs';

function safeLstat(p) {
  try { return lstatSync(p); } catch { return null; }
}

function removeIfEmpty(dir) {
  try {
    if (existsSync(dir) && readdirSync(dir).length === 0) {
      rmSync(dir, { recursive: true, force: true });
    }
  } catch {}
}

export function uninstallSkills({
  home = homedir(),
  all = false,
  skills = [],
  hosts = [],
  restoreCodexAgents = true
} = {}) {
  const root = resolve(home);
  const selected = selectSkills({ all, skills, hosts });
  const backupRoot = join(root, '.lean-agent-delegator', 'backups');
  const actions = [];

  for (const skill of selected) {
    const targets = resolveSkillInstallPaths(skill, root);
    const skillBackupDir = join(backupRoot, skill.id);
    const manifestPath = join(skillBackupDir, 'manifest.json');

    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      if (manifest.hadSkillFile && existsSync(join(skillBackupDir, 'SKILL.md'))) {
        mkdirSync(dirname(targets.skillFile), { recursive: true });
        copyFileSync(join(skillBackupDir, 'SKILL.md'), targets.skillFile);
        actions.push(`${skill.id}: restored original SKILL.md`);
      } else if (existsSync(targets.skillFile)) {
        unlinkSync(targets.skillFile);
        actions.push(`${skill.id}: removed SKILL.md`);
      }

      if (manifest.hadLauncherFile && existsSync(join(skillBackupDir, skill.launcher))) {
        mkdirSync(dirname(targets.launcherFile), { recursive: true });
        copyFileSync(join(skillBackupDir, skill.launcher), targets.launcherFile);
        actions.push(`${skill.id}: restored original ${skill.launcher}`);
      } else if (existsSync(targets.launcherFile)) {
        unlinkSync(targets.launcherFile);
        actions.push(`${skill.id}: removed ${skill.launcher}`);
      }

      if (targets.configLink && !manifest.hadConfigLink) {
        const st = safeLstat(targets.configLink);
        if (st) {
          if (st.isSymbolicLink()) unlinkSync(targets.configLink);
          else rmSync(targets.configLink, { recursive: true, force: true });
          actions.push(`${skill.id}: removed config skill link`);
        }
      }

      removeIfEmpty(dirname(targets.launcherFile));
      removeIfEmpty(targets.dir);
      rmSync(skillBackupDir, { recursive: true, force: true });
    } else if (existsSync(targets.dir)) {
      rmSync(targets.dir, { recursive: true, force: true });
      actions.push(`${skill.id}: removed directory (no prior backup)`);
    }
  }

  if (restoreCodexAgents) {
    const agentsBackupDir = join(backupRoot, '_codex-agents');
    const manifestPath = join(agentsBackupDir, 'manifest.json');
    if (existsSync(manifestPath)) {
      const agentsTarget = join(root, '.codex', 'AGENTS.md');
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      if (manifest.hadAgents && existsSync(join(agentsBackupDir, 'AGENTS.md'))) {
        mkdirSync(dirname(agentsTarget), { recursive: true });
        copyFileSync(join(agentsBackupDir, 'AGENTS.md'), agentsTarget);
        actions.push('codex-agents: restored original ~/.codex/AGENTS.md');
      } else if (existsSync(agentsTarget)) {
        unlinkSync(agentsTarget);
        actions.push('codex-agents: removed ~/.codex/AGENTS.md');
      }
      rmSync(agentsBackupDir, { recursive: true, force: true });
    }
  }

  removeIfEmpty(backupRoot);
  removeIfEmpty(join(root, '.lean-agent-delegator'));

  return { ok: true, home: root, actions };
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
  let home = homedir();
  let restoreCodexAgents = true;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help') {
      console.log(`Usage: node scripts/uninstall.mjs [--all | --skills a,b | --for agy|claude|codex] [--keep-codex-agents] [--home <dir>]\nValid skills: ${SKILL_CATALOG.map(s => s.id).join(', ')}`);
      process.exit(0);
    }
    else if (a === '--all') all = true;
    else if (a === '--skills') skills.push(args[++i]);
    else if (a === '--for') hosts.push(args[++i]);
    else if (a === '--keep-codex-agents') restoreCodexAgents = false;
    else if (a === '--home') home = resolve(args[++i]);
    else {
      console.error(`Unknown argument: ${a}`);
      process.exit(1);
    }
  }

  if (!all && skills.length === 0 && hosts.length === 0) all = true;

  try {
    console.log(JSON.stringify(uninstallSkills({ home, all, skills, hosts, restoreCodexAgents }), null, 2));
  } catch (err) {
    console.error(`[uninstall] ${err.message}`);
    process.exit(1);
  }
}
