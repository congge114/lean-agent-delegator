# lean-agent-delegator

[English](README.md) | **简体中文**

面向 **Antigravity (`agy`) ↔ Claude Code (`claude`) ↔ OpenAI Codex (`codex`)** 的低消耗多 Agent 协同委派技能套件。

核心理念：**按各端专长合理分工，不刻意硬卡某一方包揽全部编码，同时守住极低上下文开销的工程纪律**——通过 ≤ 150 行的极简任务单、启动前询问 Codex 模型、裁剪隐藏插件/记忆/MCP 注入、单次批处理、硬性重试上限，以及内置防递归护栏，既让多端协作丝滑高效，又避免无意义的额度浪费。

---

## 完整 6 组互调矩阵

| Skill 名称 | 主控 Agent | 副 Agent CLI（低消耗执行） | 最适合委派的场景 | 原生安装目录 |
| --- | --- | --- | --- | --- |
| [`agy-to-codex`](skills/agy-to-codex/SKILL.md) | **Antigravity** | `codex`（`codex-lean-exec.mjs`） | 中大型功能实现、多文件开发/重构、核心业务逻辑、算法/并发、配套单测 | `~/.gemini/skills/agy-to-codex/` |
| [`agy-to-claude`](skills/agy-to-claude/SKILL.md) | **Antigravity** | `claude`（`claude-lean-exec.mjs`） | 功能代码编写、多文件惯用法重构、前端/UI 组件架构、多层 Bug 排查、独立二审 | `~/.gemini/skills/agy-to-claude/` |
| [`claude-to-codex`](skills/claude-to-codex/SKILL.md) | **Claude Code** | `codex`（`codex-lean-exec.mjs`） | 重型算法/并发/底层系统实现、契约已定稿的多文件核心重写 | `~/.claude/skills/claude-to-codex/` |
| [`claude-to-agy`](skills/claude-to-agy/SKILL.md) | **Claude Code** | `agy`（`agy-lean-exec.mjs`） | 超大上下文跨仓综合分析、大型架构审计、高风险 Diff 独立二审 | `~/.claude/skills/claude-to-agy/` |
| [`codex-to-claude`](skills/codex-to-claude/SKILL.md) | **Codex** | `claude`（`claude-lean-exec.mjs`） | 前端/UI 架构打磨、多模块惯用法重构、高风险 Code Review | `~/.codex/skills/codex-to-claude/` |
| [`codex-to-agy`](skills/codex-to-agy/SKILL.md) | **Codex** | `agy`（`agy-lean-exec.mjs`） | 超大上下文跨模块/多文档综合分析、独立架构与发布 Diff 审查、边界清晰的实现切片 | `~/.codex/skills/codex-to-agy/` |

---

## 3 个零依赖轻量化启动器如何砍掉隐藏开销？

| 副 Agent CLI | 包装启动器 | 轻量化参数与防膨胀机制 |
| --- | --- | --- |
| **Codex CLI** (`codex exec`) | [`bin/codex-lean-exec.mjs`](bin/codex-lean-exec.mjs) | `--ephemeral`、`-s workspace-write`（替代已废弃 `--full-auto`）、禁用 `memories`/`plugins`/`apps`/`browser_use`、**动态读取 `$CODEX_HOME/config.toml` 仅禁用本机实际存在的 MCP**（绝不因缺配置报错）、默认推理档位 `low` |
| **Claude Code** (`claude -p`) | [`bin/claude-lean-exec.mjs`](bin/claude-lean-exec.mjs) | `-p` 无头模式、`--no-session-persistence`、`--strict-mcp-config`（屏蔽全部全局/项目/插件 MCP 工具 schema 膨胀）、`--permission-mode acceptEdits`、`--max-turns 8`、`--effort low`、通过 `--append-system-prompt` 注入精简 Worker 纪律（不修改你的 `~/.claude/CLAUDE.md`） |
| **Antigravity CLI** (`agy --print`) | [`bin/agy-lean-exec.mjs`](bin/agy-lean-exec.mjs) | `--print`、`--disable-slash-commands`、`--mode accept-edits`（只读审查用 `plan`）、`--sandbox`、`--effort low`、`--print-timeout 15m` |

### 内置防递归互调护栏（`LEAN_DELEGATOR_DEPTH`）
同时安装对称组合（如 `agy-to-codex` + `codex-to-agy`、`agy-to-claude` + `claude-to-agy` 或 `claude-to-codex` + `codex-to-claude`）完全安全：
- 每次启动副 Agent 时，启动器自动注入环境变量 `LEAN_DELEGATOR_DEPTH=1`；
- 若副 Agent 在执行期间试图反向再调用另一个委派启动器，进程会**立刻拦截并报错退出**，彻底杜绝双向套娃死循环烧额度（仅显式传 `--allow-nested` 才放行）。

---

## 6 组 Skill 共享的核心低消耗铁律

1. **按专长合理分工**：主控做好需求澄清、代码检索/定位、架构与契约整理、极小随手改动（≤ ~30 行）与最终 Diff 验收；中大型功能开发、重构、UI/前端、算法/测试或超大上下文审计按各自强项自然委派，不刻意让主控硬扛全部代码，也不把模糊摸索扔给副 Agent。
2. **调用 Codex 前先问模型**：涉及 Codex 的委派在启动前会先询问本次想用的模型（若本轮消息已指定则直接执行）。
3. **固定 6 段极简任务单（≤ 150 行）**：仅传目标、精确路径与改动点、定稿契约与边界、5–20 行局部代码锚点、禁改边界和 1 条最窄验证命令；严禁透传主控思考过程或聊天历史。
4. **单次批处理 + 重试硬上限 = 1**：同需求合并为单次调用；副 Agent 产出后 ≤ 30 行小偏差由主控直接本地修尾；核心逻辑跑偏最多用增量修正单补派 1 次。

---

## 快速安装

环境要求：Node.js `>= 20`，以及你实际要联动的本地 CLI（`agy` / `claude` / `codex`）。

```bash
# 查看全部 6 组 Skill
node scripts/install.mjs --list

# 按需只装你常用的几组（推荐）
node scripts/install.mjs --skills codex-to-agy,codex-to-claude,agy-to-claude

# 按主控平台整组安装（agy | claude | codex）
node scripts/install.mjs --for agy
node scripts/install.mjs --for codex
node scripts/install.mjs --for claude

# 安装完整 6 组矩阵（可选附带 ~/.codex/AGENTS.md Lean Worker 纪律）
node scripts/install.mjs --all --with-codex-agents
```

先预览不写盘：
```bash
node scripts/install.mjs --all --dry-run
```

安装完成后，**新开会话或重启对应 Agent 客户端**即可加载新版 Skill 触发描述。

### 零消耗预览任意启动器参数

```bash
node bin/codex-lean-exec.mjs --dry-run
node bin/claude-lean-exec.mjs --dry-run
node bin/agy-lean-exec.mjs --dry-run
```

### 常用环境变量

| 环境变量 | 说明 |
| --- | --- |
| `LEAN_CODEX_MODEL` / `LEAN_CLAUDE_MODEL` / `LEAN_AGY_MODEL` | 各副 Agent 默认模型（未设则沿用各自 CLI 默认值；macOS 非交互 zsh 建议写进 `~/.zshenv`） |
| `LEAN_CODEX_EFFORT` / `LEAN_CLAUDE_EFFORT` / `LEAN_AGY_EFFORT` | 默认推理档位（默认 `low`） |
| `LEAN_CLAUDE_MAX_TURNS` | Claude Code 默认最大工具轮次上限（默认 `8`） |
| `LEAN_CODEX_FULL_RUNTIME=1` / `LEAN_CLAUDE_FULL_RUNTIME=1` | 临时逃生舱：恢复完整本机 MCP/插件环境 |

---

## 卸载与一键恢复

首次安装会自动将你原有的同名 `SKILL.md` 与 `~/.codex/AGENTS.md` 备份至 `~/.lean-agent-delegator/backups/`，随时可无损还原：

```bash
# 卸载指定 Skill
node scripts/uninstall.mjs --skills codex-to-agy,codex-to-claude

# 全部卸载并还原安装前原有文件
node scripts/uninstall.mjs --all
```

---

## 离线自测与脱敏检查（0 API 消耗）

```bash
node scripts/smoke-test.mjs
```

---

## License

MIT — 详见 [LICENSE](LICENSE)。
