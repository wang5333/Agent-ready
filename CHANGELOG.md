# Changelog

All notable changes to **AgentReady** are documented in this file.

## [0.3.0] - 2026-12-14

### Added
- **npm package distribution as `agents-ready`**: exposes both `agents-ready` and `agentready` CLI binaries for one-command `npx agents-ready doctor` usage, with `publishConfig` (`access: "public"`, `provenance: true`).
- **Bundled TypeScript declarations (`src/index.d.ts`)**: added full `.d.ts` definitions matching all public ESM exports in `src/index.mjs`, wired via `package.json#types` and conditional `exports`.
- **Tarball consumer verification (`npm run pack:verify`)**: added `scripts/verify-pack.mjs` and three-platform CI `pack-verify` jobs (Linux, macOS, Windows) that pack a real `.tgz`, run offline `npm install`, verify bin shims, CLI execution, and package `exports` resolution.
- **Automated npm release workflow (`.github/workflows/release.yml`)**: publishes signed GitHub Releases with Sigstore provenance via npm OIDC Trusted Publishing (with optional `NPM_TOKEN` fallback) and supports safe `workflow_dispatch` dry runs.

### Fixed
- **Executable CLI permissions**: set mode `100755` on `bin/agentready.js` for POSIX installs.
- **Dynamic SARIF tool version**: `formatDoctorSarif()` now defaults its SARIF driver version to the current `package.json` version instead of a hardcoded `0.2.0`.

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
