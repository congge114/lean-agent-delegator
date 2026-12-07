#!/usr/bin/env node
/**
 * smoke-test.mjs — Zero-API-cost verification suite + privacy/secret scanner.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertNotNested as assertCodexNotNested,
  buildCodexExecArgs,
  readConfiguredMcpServers
} from '../bin/codex-lean-exec.mjs';
import {
  assertNotNested as assertClaudeNotNested,
  buildClaudeExecArgs
} from '../bin/claude-lean-exec.mjs';
import {
  assertNotNested as assertAgyNotNested,
  buildAgyExecArgs
} from '../bin/agy-lean-exec.mjs';
import { installSkills, SKILL_CATALOG } from './install.mjs';
import { uninstallSkills } from './uninstall.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const tmp = mkdtempSync(join(tmpdir(), 'lean-agent-delegator-test-'));

try {
  // 1. Codex launcher tests
  const mockCodexHome = join(tmp, 'codex-home');
  mkdirSync(mockCodexHome, { recursive: true });
  writeFileSync(
    join(mockCodexHome, 'config.toml'),
    '[mcp_servers.alpha]\ncommand = "node"\n[mcp_servers.alpha.env]\nA = "1"\n[mcp_servers.context7]\ncommand = "npx"\n'
  );
  assert.deepEqual(readConfiguredMcpServers({ codexHome: mockCodexHome }), ['alpha', 'context7']);
  const codexBuilt = buildCodexExecArgs({ codexHome: mockCodexHome, cwd: tmp, keepMcp: ['context7'] });
  assert.ok(codexBuilt.args.includes('--ephemeral'));
  assert.ok(codexBuilt.args.includes('mcp_servers.alpha.enabled=false'));
  assert.ok(!codexBuilt.args.includes('mcp_servers.context7.enabled=false'));
  assert.ok(codexBuilt.args.includes('model_reasoning_effort="low"'));
  assert.throws(() => assertCodexNotNested({ env: { LEAN_DELEGATOR_DEPTH: '1' } }), /Refusing nested delegation/);
  assert.doesNotThrow(() => assertCodexNotNested({ allowNested: true, env: { LEAN_DELEGATOR_DEPTH: '1' } }));
  console.log('PASS [1/5] codex-lean-exec dynamic MCP, effort, and anti-recursion tests');

  // 2. Claude Code launcher tests
  const claudeBuilt = buildClaudeExecArgs({
    taskFile: '.lean_claude_task.md',
    effort: 'low',
    maxTurns: 8,
    allowedTools: ['Bash(npm test *)']
  });
  assert.equal(claudeBuilt.args[0], '-p');
  assert.ok(claudeBuilt.args.includes('--no-session-persistence'));
  assert.ok(claudeBuilt.args.includes('--strict-mcp-config'));
  assert.ok(claudeBuilt.args.includes('--permission-mode') && claudeBuilt.args.includes('acceptEdits'));
  assert.ok(claudeBuilt.args.includes('--max-turns') && claudeBuilt.args.includes('8'));
  assert.ok(claudeBuilt.args.includes('--effort') && claudeBuilt.args.includes('low'));
  assert.ok(claudeBuilt.args.includes('--allowedTools') && claudeBuilt.args.includes('Bash(npm test *)'));
  assert.ok(claudeBuilt.args.includes('--append-system-prompt'));
  const claudeFull = buildClaudeExecArgs({ fullRuntime: true });
  assert.ok(!claudeFull.args.includes('--strict-mcp-config'));
  assert.throws(() => assertClaudeNotNested({ env: { LEAN_DELEGATOR_DEPTH: '1' } }), /Refusing nested delegation/);
  console.log('PASS [2/5] claude-lean-exec strict-mcp, max-turns, effort, and anti-recursion tests');

  // 3. Antigravity CLI launcher tests
  const agyBuilt = buildAgyExecArgs({ mode: 'plan', effort: 'low', printTimeout: '10m' });
  assert.ok(agyBuilt.args.includes('--print'));
  assert.ok(agyBuilt.args.includes('--mode') && agyBuilt.args.includes('plan'));
  assert.ok(agyBuilt.args.includes('--sandbox'));
  assert.ok(agyBuilt.args.includes('--disable-slash-commands'));
  assert.ok(agyBuilt.args.includes('--effort') && agyBuilt.args.includes('low'));
  assert.ok(agyBuilt.args.includes('--print-timeout') && agyBuilt.args.includes('10m'));
  assert.throws(() => assertAgyNotNested({ env: { LEAN_DELEGATOR_DEPTH: '1' } }), /Refusing nested delegation/);
  console.log('PASS [3/5] agy-lean-exec print, sandbox, slash-disable, and anti-recursion tests');

  // 4. All 6 skills frontmatter + sandbox install/uninstall round-trip across ~/.gemini, ~/.claude, ~/.codex
  for (const skill of SKILL_CATALOG) {
    const content = readFileSync(join(REPO_ROOT, 'skills', skill.id, 'SKILL.md'), 'utf8');
    assert.match(content, new RegExp(`^---\\nname: ${skill.id}\\ndescription: .+\\n---`), `Bad frontmatter in ${skill.id}`);
    assert.ok(content.includes(skill.launcher), `${skill.id} should reference ${skill.launcher}`);
    assert.ok(content.includes('LEAN_DELEGATOR_DEPTH'), `${skill.id} should document anti-recursion rule`);
  }

  const sandboxHome = join(tmp, 'home');
  const existingAgents = join(sandboxHome, '.codex', 'AGENTS.md');
  mkdirSync(dirname(existingAgents), { recursive: true });
  writeFileSync(existingAgents, '# user original codex agents\n');

  const inst = installSkills({ home: sandboxHome, all: true, withCodexAgents: true });
  assert.equal(inst.ok, true);
  assert.equal(inst.installed.length, 6);
  assert.ok(existsSync(join(sandboxHome, '.gemini', 'skills', 'agy-to-claude', 'scripts', 'claude-lean-exec.mjs')));
  assert.ok(existsSync(join(sandboxHome, '.claude', 'skills', 'claude-to-codex', 'scripts', 'codex-lean-exec.mjs')));
  assert.ok(existsSync(join(sandboxHome, '.codex', 'skills', 'codex-to-agy', 'scripts', 'agy-lean-exec.mjs')));

  // Re-install must preserve original backup
  installSkills({ home: sandboxHome, all: true, withCodexAgents: true });

  const uninst = uninstallSkills({ home: sandboxHome, all: true });
  assert.equal(uninst.ok, true);
  assert.equal(readFileSync(existingAgents, 'utf8'), '# user original codex agents\n');
  assert.equal(existsSync(join(sandboxHome, '.claude', 'skills', 'claude-to-codex')), false);
  assert.equal(existsSync(join(sandboxHome, '.gemini', 'skills', 'agy-to-claude')), false);
  console.log('PASS [4/5] All 6 skills validated + full 3-host install/uninstall round-trip passed');

  // 5. Privacy & secret leak scan
  const forbiddenPatterns = [
    { label: 'macOS user home path', re: /\/Users\/[A-Za-z0-9._-]+/ },
    { label: 'Windows user home path', re: /C:\\Users\\[A-Za-z0-9._-]+/i },
    { label: 'API secret key', re: /\bsk-[A-Za-z0-9]{16,}\b/ },
    { label: 'Email address', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ }
  ];
  const violations = [];
  function walk(dir) {
    for (const entry of readdirSync(dir)) {
      if (entry === '.git' || entry === 'node_modules') continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else {
        const rel = relative(REPO_ROOT, full);
        if (rel === 'scripts/smoke-test.mjs') continue;
        const text = readFileSync(full, 'utf8');
        for (const p of forbiddenPatterns) {
          const m = p.re.exec(text);
          if (m) violations.push(`${rel}: matched ${p.label} (${m[0]})`);
        }
      }
    }
  }
  walk(REPO_ROOT);
  assert.deepEqual(violations, [], `Privacy/secret scan failed:\n${violations.join('\n')}`);
  console.log('PASS [5/5] Privacy & secret leak scan clean (0 violations)');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
