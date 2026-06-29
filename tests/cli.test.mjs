import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const cli = join(process.cwd(), 'bin', 'agentready.js');

function createRepo() {
  const root = mkdtempSync(join(tmpdir(), 'agentready-cli-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'cli-demo',
    description: 'CLI demo',
    scripts: {
      test: 'node --test',
    },
  }, null, 2));
  writeFileSync(join(root, 'README.md'), '# CLI Demo\n');
  return root;
}

function run(args, cwd = process.cwd()) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

test('init writes bilingual agent files', () => {
  const root = createRepo();
  const result = run(['init', '--cwd', root]);

  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(root, 'AGENTS.md')));
  assert.ok(existsSync(join(root, 'CLAUDE.md')));
  assert.ok(existsSync(join(root, 'AI_CONTEXT.md')));
  assert.ok(existsSync(join(root, '.cursor', 'rules', 'agentready.mdc')));

  const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8');
  assert.match(agents, /AI Agent Instructions/);
  assert.match(agents, /AI 代理协作说明/);
});

test('plan writes task plan with user request', () => {
  const root = createRepo();
  const result = run(['plan', 'add auth flow', '--cwd', root]);

  assert.equal(result.status, 0, result.stderr);
  const plan = readFileSync(join(root, 'TASK_PLAN.md'), 'utf8');
  assert.match(plan, /add auth flow/);
  assert.match(plan, /AI 代理执行计划/);
});

test('mcp writes starter server', () => {
  const root = createRepo();
  const result = run(['mcp', '--cwd', root]);

  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(root, 'mcp-server', 'server.mjs')));
  assert.ok(existsSync(join(root, 'mcp-server', 'package.json')));
});
