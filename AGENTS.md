# AGENTS.md — AgentReady Development Guide

## Project Purpose

AgentReady is a zero-dependency Node.js (`>=18`) CLI, library, and GitHub Action that audits, scores, and scaffolds repository readiness for OpenAI Codex, Claude Code, Cursor, and MCP agents.

## Core Commands

Run full verification before finishing any change:

- `npm run check` — runs syntax validation (`npm run syntax`), all tests (`npm test`), and self-audit (`node bin/agentready.js doctor --ci --min-score 80`)
- `npm run pack:verify` — builds the npm tarball, installs it offline into a temporary consumer directory, and verifies the packaged CLI and ESM exports
- `npm test` — runs all `tests/*.test.mjs` via `node scripts/run-tests.mjs`
- `npm run syntax` — checks all `.js` / `.mjs` files with `node --check`

## Architecture

- `bin/agentready.js` — CLI entrypoint
- `src/cli.mjs` — argument parser and command dispatcher
- `src/index.mjs` — public programmatic exports
- `src/index.d.ts` — TypeScript declarations matching `src/index.mjs`
- `src/core/scanner.mjs` — repository scanner (languages, lockfiles, commands, risky paths)
- `src/core/codex-mcp.mjs` — `.codex/config.toml` & MCP JSON config parser + secret scanner
- `src/core/doctor.mjs` — readiness scorer (0–100), rule engine, SARIF 2.1.0 / Markdown / text formatters
- `src/commands/` — CLI subcommands (`doctor`, `init`, `lint-instructions`, `mcp`, `guard`, `plan`, `memory`, `handoff`, `audit`, `scan`)
- `tests/` — unit and integration tests using `node:test`

## Boundaries

- Do not add external runtime dependencies to `package.json`; keep the CLI 100% Node built-ins.
- Do not break cross-platform compatibility (Windows paths, macOS/Linux symlinks).
- Do not commit secrets, `.env` files, or generated report artifacts (`.agentready-ci/`).
- Keep `AGENTS.md` commands synchronized with `package.json` scripts.
