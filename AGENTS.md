# AGENTS.md - AgentReady Development Instructions / AgentReady 开发说明

## Project Purpose / 项目目标

AgentReady is a local-first CLI that prepares repositories for AI coding agents by generating context, instructions, handoff notes, memory, audit reports, task plans, regression reports, and MCP starter servers.

AgentReady 是一个本地优先的 CLI，用来把仓库准备成 AI 编程代理更容易接手的工作环境。

## Commands / 命令

- `npm test` - run syntax checks and Node test suite.
- `node bin/agentready.js --help` - inspect CLI help.
- `node bin/agentready.js init --cwd <repo>` - generate agent-ready files for a target repo.

## Rules / 规则

- Keep runtime dependencies minimal; prefer Node built-ins.
- Keep outputs readable Markdown.
- Preserve bilingual English/Chinese content in user-facing docs and generated templates.
- Do not add network calls to core commands without a clear opt-in.
- Add or update tests when scanner or command behavior changes.
- 尽量保持无运行时依赖，优先使用 Node 内置模块。
- 输出保持为可读 Markdown。
- 面向用户的文档和模板保持中英文双语。
- 核心命令不要默认联网，除非明确 opt-in。
- 扫描器或命令行为变化时同步更新测试。

## Sensitive Files / 敏感文件

- `src/core/scanner.mjs` affects all commands.
- `src/cli.mjs` affects command routing and options.
- `README.md` must stay bilingual.
- `tests/*.test.mjs` must stay deterministic and not rely on external network.
