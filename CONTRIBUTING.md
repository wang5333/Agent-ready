# Contributing to AgentReady

Thank you for your interest in contributing to **AgentReady**.

## Principles

- **Zero runtime dependencies**: keep `package.json` dependency-free using built-in Node.js (`>=18`) APIs.
- **Deterministic by default**: every core command must work offline without requiring API keys.
- **Cross-platform**: avoid Unix-only shell assumptions; code and tests must pass on Linux, macOS, and Windows.

## Local Development

```bash
git clone https://github.com/wang5333/Agent-ready.git
cd Agent-ready
npm run check
```

`npm run check` runs:
1. Syntax validation on every `.js` and `.mjs` file (`npm run syntax`)
2. The full `node:test` test suite (`npm test`)
3. Self-audit dogfooding (`node bin/agentready.js doctor --ci --min-score 80`)

## Submitting Pull Requests

1. Open an issue or describe the problem clearly in your PR description.
2. Add or update unit/integration tests under `tests/` covering the bug or feature.
3. Run `npm run check` and ensure all checks pass.
4. Keep changes focused and update `README.md` / `CHANGELOG.md` when CLI behavior changes.
