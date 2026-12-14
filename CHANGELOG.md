# Changelog

All notable changes to **AgentReady** are documented in this file.

## [0.2.1] - 2026-12-13

### Fixed
- **Windows Node 18/20 test runner compatibility**: replaced shell glob `node --test tests/*.test.mjs` with a cross-platform Node test runner (`scripts/run-tests.mjs`), verified green across Linux, macOS, and Windows on Node 18, 20, and 22.

## [0.2.0] - 2026-12-13

### Added
- **`agentready doctor` (aliases: `score`, `check`)**: deterministic 0–100 repository readiness audit across 6 weighted categories (Agent Instructions, Verification & CI, Codex & MCP Config, Instruction-Script Sync, Repo Hygiene & Safety, Governance & Context).
- **Codex & MCP configuration validator (`src/core/codex-mcp.mjs`)**: parses `.codex/config.toml` (both unquoted `[mcp_servers.name]` and quoted `[mcp_servers."name"]` tables) and `.mcp.json` / `.cursor/mcp.json` / `.vscode/mcp.json`, flagging malformed syntax, missing `command`/`url` definitions, and accidentally hardcoded API tokens.
- **Instruction-to-script drift detection (`AR006`)**: verifies that package scripts referenced inside `AGENTS.md` / `CLAUDE.md` / Cursor rules actually exist in `package.json`.
- **Multiple report formats & CI gating**: `--format text|json|markdown|sarif` (SARIF 2.1.0 for GitHub Code Scanning), `--ci`, `--min-score <0-100>`, and `--fail-on error|warning|none`.
- **Reusable GitHub Action (`action.yml`)** and cross-platform CI matrix (Linux, macOS, Windows × Node 18, 20, 22).
- **Programmatic ESM library entrypoint (`src/index.mjs`)** and `--version` / `-v` CLI flag.
- **Upgraded project-local MCP server (`agentready mcp`)**: adds `list_repo_files` and `search_repo` tools, symlink-safe path boundary checks, `.env`/`.pem`/`.key` secret blocking, and `.codex/config.toml` registration snippet.

### Fixed
- **JSON-RPC 2.0 notification handling in generated MCP server**: `notifications/initialized` and other id-less notifications are now handled silently per the MCP specification instead of returning an invalid error response.
- **`--lang en|zh|both` in `agentready init`**: now properly emits English-only, Chinese-only, or bilingual files.
- **Package manager detection in `scanRepository`**: generates `pnpm`, `yarn`, `bun`, `uv`, or `go test ./...` commands based on detected lockfiles and manifests instead of always defaulting to `npm`.
- **Scanner performance**: bounded Cocos Creator detection so large TypeScript repositories are not read synchronously file-by-file.

## [0.1.0] - 2026-06-29

### Added
- Initial release of AgentReady CLI (`scan`, `init`, `plan`, `handoff`, `memory`, `audit`, `mcp`, `guard`, `lint-instructions`).
