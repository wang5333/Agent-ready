import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandAudit } from './commands/audit.mjs';
import { commandDoctor } from './commands/doctor.mjs';
import { commandGuard } from './commands/guard.mjs';
import { commandHandoff } from './commands/handoff.mjs';
import { commandInit } from './commands/init.mjs';
import { commandLintInstructions } from './commands/lint-instructions.mjs';
import { commandMcp } from './commands/mcp.mjs';
import { commandMemory } from './commands/memory.mjs';
import { commandPlan } from './commands/plan.mjs';
import { commandScan } from './commands/scan.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));

const commands = new Map([
  ['doctor', commandDoctor],
  ['score', commandDoctor],
  ['check', commandDoctor],
  ['scan', commandScan],
  ['init', commandInit],
  ['handoff', commandHandoff],
  ['memory', commandMemory],
  ['audit', commandAudit],
  ['plan', commandPlan],
  ['mcp', commandMcp],
  ['guard', commandGuard],
  ['lint-instructions', commandLintInstructions],
]);

export async function main(argv) {
  const parsed = parseArgs(argv);

  if (parsed.options.version || parsed.options.v || parsed.command === '--version' || parsed.command === '-v') {
    console.log(pkg.version);
    return;
  }

  if (!parsed.command || parsed.command === '--help' || parsed.command === '-h' || parsed.options.help || parsed.options.h) {
    printHelp();
    return;
  }

  const command = commands.get(parsed.command);
  if (!command) {
    throw new Error(`Unknown command: ${parsed.command}`);
  }

  const context = {
    cwd: resolve(parsed.options.cwd || process.cwd()),
    outDir: parsed.options.out ? resolve(parsed.options.out) : null,
    lang: parsed.options.lang || 'both',
    write: parsed.options.write !== 'false',
    version: pkg.version,
    args: parsed.positionals,
    options: parsed.options,
  };

  await command(context);
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = {};
  const positionals = [];

  for (let i = 0; i < rest.length; i++) {
    const value = rest[i];
    if (value === '-h') {
      options.h = true;
      continue;
    }
    if (value === '-v') {
      options.v = true;
      continue;
    }
    if (!value.startsWith('--')) {
      positionals.push(value);
      continue;
    }

    const raw = value.slice(2);
    const eqIndex = raw.indexOf('=');
    if (eqIndex !== -1) {
      options[raw.slice(0, eqIndex)] = raw.slice(eqIndex + 1);
      continue;
    }

    const next = rest[i + 1];
    if (next && !next.startsWith('-')) {
      options[raw] = next;
      i++;
    } else {
      options[raw] = true;
    }
  }

  return { command, options, positionals };
}

function printHelp() {
  console.log(`AgentReady v${pkg.version} — Make any repository ready for Codex, Claude Code, Cursor, and MCP agents.

Usage:
  agents-ready <command> [options]   (alias: agentready)

Commands:
  doctor                Audit readiness score (0-100), validate .codex/config.toml & MCP configs, export SARIF/JSON
  score                 Alias for doctor
  check                 Alias for doctor
  scan                  Print repository context as JSON
  init                  Generate AGENTS.md, CLAUDE.md, Cursor rules, AI_CONTEXT.md
  lint-instructions     Lint AGENTS.md / CLAUDE.md / Cursor / Copilot instructions & script drift
  mcp                   Generate a JSON-RPC 2.0 project-local MCP stdio server starter
  guard                 Generate REGRESSION.md from current git diff
  plan "<task>"         Generate TASK_PLAN.md for an AI coding agent
  memory                Build MEMORY.md from repo docs and git history
  handoff               Generate HANDOFF.md from transcript/log text
  audit                 Generate AUDIT.md from tool-call logs and git status

Options:
  --cwd <path>          Repository path (default: current directory)
  --out <path>          Output directory (default: repository root)
  --input <path>        Transcript/log file for handoff or audit
  --lang en|zh|both     Output language for generated files (default: both)
  --format <fmt>        Doctor output format: text | json | markdown | sarif (default: text)
  --ci                  Exit non-zero if score or findings fail policy gates
  --min-score <0-100>   Minimum passing score for doctor (default: 60 when --ci is set)
  --fail-on <level>     CI failure threshold: error | warning | none (default: error)
  --write true|false    Control file writing (doctor prints by default unless --write true or --out is set)
  -v, --version         Print version
  -h, --help            Show help
`);
}
