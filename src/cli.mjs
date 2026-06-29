import { resolve } from 'node:path';
import { commandAudit } from './commands/audit.mjs';
import { commandGuard } from './commands/guard.mjs';
import { commandHandoff } from './commands/handoff.mjs';
import { commandInit } from './commands/init.mjs';
import { commandLintInstructions } from './commands/lint-instructions.mjs';
import { commandMemory } from './commands/memory.mjs';
import { commandMcp } from './commands/mcp.mjs';
import { commandPlan } from './commands/plan.mjs';
import { commandScan } from './commands/scan.mjs';

const commands = new Map([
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

  if (!parsed.command || parsed.options.help || parsed.options.h) {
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
    if (next && !next.startsWith('--')) {
      options[raw] = next;
      i++;
    } else {
      options[raw] = true;
    }
  }

  return { command, options, positionals };
}

function printHelp() {
  console.log(`AgentReady / AI Agent 仓库准备工具

Usage:
  agentready <command> [options]

Commands:
  scan                  Print repository context as JSON / 输出仓库上下文 JSON
  init                  Generate AGENTS.md, CLAUDE.md, Cursor rules, AI_CONTEXT.md
  handoff               Generate HANDOFF.md from transcript/log text
  memory                Build MEMORY.md from repo docs and git history
  audit                 Generate AUDIT.md from tool-call logs and git status
  plan "<task>"          Generate TASK_PLAN.md for an AI coding agent
  mcp                   Generate a project-local MCP server starter
  guard                 Generate REGRESSION.md from current git diff
  lint-instructions     Check AGENTS.md / CLAUDE.md / Cursor rules quality

Options:
  --cwd <path>          Repository path. Default: current directory
  --out <path>          Output directory. Default: repository root
  --input <path>        Transcript/log file for handoff or audit
  --lang zh|en|both     Output language. Default: both
  --write false         Print instead of writing files
`);
}
