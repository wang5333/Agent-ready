# AgentReady

[![CI](https://github.com/wang5333/Agent-ready/actions/workflows/ci.yml/badge.svg)](https://github.com/wang5333/Agent-ready/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/wang5333/Agent-ready.svg)](https://github.com/wang5333/Agent-ready/releases)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](package.json)

**Audit, score, and scaffold repository readiness for OpenAI Codex, Claude Code, Cursor, and MCP agents — zero runtime dependencies, deterministic by default.**

让任意代码仓库对 OpenAI Codex、Claude Code、Cursor 和 MCP Agent 真正就绪：零外部依赖、确定性评分、CI 门禁与 SARIF 导出。

---

## Why AgentReady?

Coding agents rarely fail because of model intelligence alone; they fail on concrete repository friction:
- Missing or bloated `AGENTS.md` / `CLAUDE.md` / Cursor rules
- **Instruction-to-script drift**: `AGENTS.md` tells Codex to run `npm run verify`, while `package.json` only defines `test`
- **Broken `.codex/config.toml` or `.mcp.json`**: malformed TOML/JSON, missing `command`/`url`, or accidentally committed API tokens
- No deterministic test/CI loop or safe project-local MCP server

AgentReady turns agent readiness into a **fast, repeatable CLI check and GitHub Action** that runs locally and in CI without requiring any LLM API key.

## Quick Start

Run directly in any repository with zero installation via `npx`:

```bash
# Audit readiness score (0–100) + Codex/MCP config validation
npx github:wang5333/Agent-ready doctor

# Enforce a CI gate and export SARIF 2.1.0 for GitHub Code Scanning
npx github:wang5333/Agent-ready doctor --ci --min-score 75 --format sarif --out .agentready-ci

# Scaffold English-only (or zh / both) agent instructions
npx github:wang5333/Agent-ready init --lang en

# Generate a JSON-RPC 2.0 compliant, zero-dependency project-local MCP server
npx github:wang5333/Agent-ready mcp
```

Or install globally directly from GitHub (exposes both `agents-ready` and `agentready`):

```bash
npm install -g github:wang5333/Agent-ready
agents-ready doctor --cwd ../your-repo
```

Or run from a local clone:

```bash
git clone https://github.com/wang5333/Agent-ready.git
cd Agent-ready
node bin/agentready.js doctor
```

### Example `agentready doctor` Output

```text
AgentReady Doctor — your-repo
Score: 95/100 (Grade A)
Findings: 0 error(s), 0 warning(s), 1 info(s)

Breakdown:
  Agent Instructions         25/25  [##########]
  Verification & CI          20/20  [##########]
  Codex & MCP Config         10/15  [#######---]
  Instruction-Script Sync    15/15  [##########]
  Repo Hygiene & Safety      15/15  [##########]
  Governance & Context       10/10  [##########]
```

## GitHub Action

Drop AgentReady into any workflow to guard `AGENTS.md`, `.codex/config.toml`, `.mcp.json`, and repository hygiene on every pull request:

```yaml
name: Agent Readiness

on: [pull_request]

jobs:
  agentready:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - uses: wang5333/Agent-ready@v0.3.0
        with:
          min-score: '75'
          fail-on: 'error'
          format: 'sarif'
          out: '.agentready-ci'
```

Upload `.agentready-ci/agentready.sarif` with `github/codeql-action/upload-sarif@v3` to surface findings directly in the GitHub Security tab.

## Commands

| Command | Purpose |
|---|---|
| `doctor` (`score`, `check`) | Score repo readiness (`0–100`), validate `.codex/config.toml` & MCP JSON configs, check script drift, export `text` / `json` / `markdown` / `sarif` |
| `init` | Generate `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/agentready.mdc`, `AI_CONTEXT.md` (`--lang en\|zh\|both`) |
| `lint-instructions` | Lint root & nested `AGENTS.md`, `CLAUDE.md`, Cursor rules, and Copilot instructions (`--ci`, `--format json`) |
| `mcp` | Scaffold a JSON-RPC 2.0 project-local MCP stdio server (`repo_context`, `read_repo_file`, `list_repo_files`, `search_repo`) with symlink & secret protection |
| `scan` | Print structured repository context (languages, lockfile-aware package managers, commands, risky paths) as JSON |
| `guard` | Analyze current git diff and generate `REGRESSION.md` risk report |
| `plan "<task>"` | Turn a feature/fix request into an executable `TASK_PLAN.md` checklist |
| `memory` | Build `MEMORY.md` from repository metadata and git history |
| `handoff` | Compress a transcript or log file (`--input`) into `HANDOFF.md` |
| `audit` | Summarize tool-call logs and git status into `AUDIT.md` |

## What `doctor` Validates

| Rule | Severity | Check |
|---|---|---|
| `AR001`–`AR005` | Warning | Missing instructions, >12 KB bloat, missing verification/boundary rules, `TODO`/`TBD`/`FIXME` placeholders |
| `AR006` | Warning | Instruction-to-`package.json` script drift (referenced script not defined in `package.json`) |
| `AR011`–`AR015` | Error / Warning | `.codex/config.toml` syntax & `[mcp_servers.*]` validation (quoted & unquoted tables), `.mcp.json` / `.cursor/mcp.json` / `.vscode/mcp.json` schema checks, hardcoded API key detection |
| `AR020`–`AR021` | Warning / Info | Detectable verification commands & CI workflows |
| `AR030`–`AR033` | Error / Warning | `README.md`, `LICENSE`, `.gitignore`, committed `.env` / `.pem` / `.key` files |
| `AR040`–`AR041` | Info | `CONTRIBUTING.md`, `SECURITY.md` |

## Programmatic API

Install with `npm install github:wang5333/Agent-ready` (ships with bundled TypeScript declarations `src/index.d.ts` and zero runtime dependencies):

```ts
import { doctorRepository, formatDoctorSarif, inspectAgentConfigs } from 'agents-ready';

const report = doctorRepository(process.cwd());
console.log(report.score, report.grade);
const sarif = formatDoctorSarif(report);
```

## Development

```bash
npm run check
npm run pack:verify
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [CHANGELOG.md](CHANGELOG.md).

## License

MIT
