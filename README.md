# AgentReady

Make any repository ready for Codex, Cursor, Claude Code, and MCP agents.

让任意仓库更适合 Codex、Cursor、Claude Code 和 MCP 类 AI Agent 接手、执行、交接和复盘。

## Why / 为什么做

AI coding agents are powerful, but they often fail for practical reasons: missing project context, unclear test commands, conflicting instructions, poor handoff notes, and no audit trail.

AI 编程代理很强，但常见失败点很实际：缺少项目上下文、测试命令不清楚、指令冲突、交接信息不足、没有工具调用审计。

AgentReady turns a repository into an agent-friendly workspace by generating the instruction, memory, planning, audit, regression, and MCP scaffolding that agents need.

AgentReady 会把一个仓库加工成 AI 友好的工作环境，自动生成指令、记忆、计划、审计、回归风险和 MCP 模板。

## Features / 功能

| Module | Output | Purpose |
|---|---|---|
| AGENTS.md Generator | `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/agentready.mdc`, `AI_CONTEXT.md` | Give agents repo-specific rules and context |
| Handoff Summary Builder | `HANDOFF.md` | Compress long work into a next-agent handoff |
| Repo Memory Builder | `MEMORY.md` | Store stable project goals, commands, and pitfalls |
| AI Tool Call Auditor | `AUDIT.md` | Review commands, failures, approvals, and diffs |
| Agent Task Planner | `TASK_PLAN.md` | Turn a user request into an executable checklist |
| MCP Server Starter Kit | `mcp-server/` | Expose repo context to MCP-capable AI clients |
| AI Regression Guard | `REGRESSION.md` | Classify changed-file risk and recommend checks |
| Prompt/Instruction Linter | `INSTRUCTION_REPORT.md` | Find missing commands, conflicts, placeholders |

| 模块 | 输出 | 作用 |
|---|---|---|
| AGENTS.md 自动生成器 | `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/agentready.mdc`, `AI_CONTEXT.md` | 给 AI 提供仓库级规则和上下文 |
| AI 交接摘要生成器 | `HANDOFF.md` | 把长任务压缩成交接文档 |
| 仓库长期记忆生成器 | `MEMORY.md` | 保存项目目标、命令和常见坑 |
| AI 工具调用审计器 | `AUDIT.md` | 复盘命令、失败、审批和 diff |
| AI 任务规划器 | `TASK_PLAN.md` | 把需求拆成可执行 checklist |
| MCP 服务模板 | `mcp-server/` | 给支持 MCP 的 AI 客户端暴露仓库上下文 |
| AI 回归风险守卫 | `REGRESSION.md` | 按变更文件判断风险和测试范围 |
| 指令检查器 | `INSTRUCTION_REPORT.md` | 检查缺命令、冲突、占位内容 |

## Install / 安装

```bash
npm install -g agentready
```

For local development:

本地开发：

```bash
git clone https://github.com/wang5333/agentready.git
cd agentready
npm test
node bin/agentready.js --help
```

## Quick Start / 快速开始

Run inside a repository:

在任意仓库根目录运行：

```bash
agentready init
agentready plan "add login with email verification"
agentready memory
agentready guard
agentready lint-instructions
```

Or point it at another repository:

也可以指定其他仓库：

```bash
agentready init --cwd ../my-project
```

## Commands / 命令

### `agentready scan`

Prints repository context as JSON.

输出仓库上下文 JSON。

```bash
agentready scan
```

### `agentready init`

Generates agent instruction files:

生成 AI 指令文件：

```text
AGENTS.md
CLAUDE.md
.cursor/rules/agentready.mdc
AI_CONTEXT.md
```

### `agentready plan "<task>"`

Generates `TASK_PLAN.md` with reading order, checklist, verification commands, risk notes, and a ready-to-paste next-agent prompt.

生成 `TASK_PLAN.md`，包含阅读顺序、执行清单、验证命令、风险提示和可复制给下个 AI 的提示。

### `agentready handoff --input transcript.txt`

Generates `HANDOFF.md` from a transcript or log file.

从对话或日志生成 `HANDOFF.md`。

### `agentready memory`

Generates `MEMORY.md` from repository metadata and recent git history.

根据仓库元数据和最近提交生成 `MEMORY.md`。

### `agentready audit --input run.log`

Generates `AUDIT.md` from AI tool-call logs plus current git status.

根据 AI 工具调用日志和当前 git 状态生成 `AUDIT.md`。

### `agentready mcp`

Generates a dependency-free MCP stdio server starter in `mcp-server/`.

在 `mcp-server/` 生成一个无外部依赖的 MCP stdio 服务模板。

### `agentready guard`

Generates `REGRESSION.md` from current git diff and recommends verification commands.

根据当前 git diff 生成 `REGRESSION.md` 并建议验证命令。

### `agentready lint-instructions`

Checks `AGENTS.md`, `CLAUDE.md`, and Cursor rules for missing verification guidance, weak boundaries, conflicts, and placeholders.

检查 `AGENTS.md`、`CLAUDE.md` 和 Cursor rules 是否缺少验证说明、边界、是否存在冲突或占位内容。

## Options / 选项

```text
--cwd <path>          Repository path. Default: current directory
--out <path>          Output directory. Default: repository root
--input <path>        Transcript/log file for handoff or audit
--lang zh|en|both     Output language. Default: both
--write false         Print instead of writing files
```

## Design Principles / 设计原则

- Local-first: no cloud account required.
- Deterministic by default: useful even without an LLM API key.
- Agent-neutral: works with Codex, Cursor, Claude Code, and MCP clients.
- Audit-friendly: every module produces readable Markdown.
- 本地优先：不需要云账号。
- 默认确定性：没有 LLM API key 也能用。
- Agent 中立：适配 Codex、Cursor、Claude Code 和 MCP 客户端。
- 易审计：所有模块都输出可读 Markdown。

## Roadmap / 路线图

- Optional LLM provider integration for deeper summaries.
- GitHub Action mode for automatic PR comments.
- Rich web UI for visual repo readiness scoring.
- Safer MCP tools for allowlisted test commands and log reading.
- 可选接入 LLM 做更深度摘要。
- GitHub Action 模式，自动评论 PR。
- Web UI 可视化仓库 AI 友好度评分。
- 更安全的 MCP 工具：白名单测试命令和日志读取。

## License / 许可证

MIT
