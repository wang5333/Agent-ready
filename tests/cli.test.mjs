import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('init writes bilingual agent files by default', () => {
  const root = createRepo();
  try {
    const result = run(['init', '--cwd', root]);

    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(join(root, 'AGENTS.md')));
    assert.ok(existsSync(join(root, 'CLAUDE.md')));
    assert.ok(existsSync(join(root, 'AI_CONTEXT.md')));
    assert.ok(existsSync(join(root, '.cursor', 'rules', 'agentready.mdc')));

    const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8');
    assert.match(agents, /AI Agent Instructions/);
    assert.match(agents, /AI 代理协作说明/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('init respects --lang en and --lang zh', () => {
  const rootEn = createRepo();
  const rootZh = createRepo();
  try {
    const resEn = run(['init', '--cwd', rootEn, '--lang', 'en']);
    assert.equal(resEn.status, 0, resEn.stderr);
    const agentsEn = readFileSync(join(rootEn, 'AGENTS.md'), 'utf8');
    assert.match(agentsEn, /AI Agent Instructions/);
    assert.doesNotMatch(agentsEn, /AI 代理协作说明/);

    const resZh = run(['init', '--cwd', rootZh, '--lang', 'zh']);
    assert.equal(resZh.status, 0, resZh.stderr);
    const agentsZh = readFileSync(join(rootZh, 'AGENTS.md'), 'utf8');
    assert.match(agentsZh, /AI 代理协作说明/);
    assert.doesNotMatch(agentsZh, /AI Agent Instructions/);
  } finally {
    rmSync(rootEn, { recursive: true, force: true });
    rmSync(rootZh, { recursive: true, force: true });
  }
});

test('plan writes task plan with user request', () => {
  const root = createRepo();
  try {
    const result = run(['plan', 'add auth flow', '--cwd', root]);

    assert.equal(result.status, 0, result.stderr);
    const plan = readFileSync(join(root, 'TASK_PLAN.md'), 'utf8');
    assert.match(plan, /add auth flow/);
    assert.match(plan, /AI 代理执行计划/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('mcp writes starter server and Codex registration README', () => {
  const root = createRepo();
  try {
    const result = run(['mcp', '--cwd', root]);

    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(join(root, 'mcp-server', 'server.mjs')));
    assert.ok(existsSync(join(root, 'mcp-server', 'package.json')));
    const readme = readFileSync(join(root, 'mcp-server', 'README.md'), 'utf8');
    assert.match(readme, /\[mcp_servers\./);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('cli supports --version and lint-instructions --format json --ci', () => {
  const root = createRepo();
  try {
    const ver = run(['--version']);
    assert.equal(ver.status, 0);
    assert.match(ver.stdout.trim(), /^\d+\.\d+\.\d+$/);

    const lint = run(['lint-instructions', '--cwd', root, '--format', 'json', '--ci']);
    assert.equal(lint.status, 1);
    const parsed = JSON.parse(lint.stdout);
    assert.ok(parsed.issues.some((i) => i.ruleId === 'AR001'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
