import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import {
  doctorRepository,
  formatDoctorMarkdown,
  formatDoctorSarif,
  inspectAgentConfigs,
  parseCodexToml,
} from '../src/index.mjs';

const cli = join(process.cwd(), 'bin', 'agentready.js');

function makeTempRepo() {
  return mkdtempSync(join(tmpdir(), 'agentready-doctor-'));
}

function runCli(args, cwd = process.cwd()) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

test('parseCodexToml parses both unquoted and quoted mcp_servers tables', () => {
  const toml = `
model = "gpt-5-codex"

[mcp_servers.local_repo]
command = "node"
args = ["mcp-server/server.mjs"]

[mcp_servers.local_repo.env]
AGENTREADY_REPO_ROOT = "."

[mcp_servers."remote-docs"]
url = "https://docs.example.com/mcp"

[mcp_servers.broken_server]
args = ["--stdio"]
`;

  const parsed = parseCodexToml(toml);
  assert.equal(parsed.syntaxErrors.length, 0);
  assert.equal(parsed.servers.length, 3);

  const local = parsed.servers.find((s) => s.name === 'local_repo');
  assert.equal(local.command, 'node');
  assert.deepEqual(local.envKeys, ['AGENTREADY_REPO_ROOT']);

  const remote = parsed.servers.find((s) => s.name === 'remote-docs');
  assert.equal(remote.url, 'https://docs.example.com/mcp');

  const broken = parsed.servers.find((s) => s.name === 'broken_server');
  assert.equal(broken.command, null);
  assert.equal(broken.url, null);
});

test('inspectAgentConfigs flags missing command/url, malformed TOML, invalid JSON, and leaked secrets', () => {
  const root = makeTempRepo();
  try {
    mkdirSync(join(root, '.codex'), { recursive: true });
    const fakeOpenAiKey = `sk-proj-${'a1b2c3d4e5f6g7h8i9j0k1l2m3'}`;
    writeFileSync(
      join(root, '.codex', 'config.toml'),
      `[mcp_servers.bad_entry
[mcp_servers.no_cmd]
args = ["foo"]
[mcp_servers.no_cmd.env]
OPENAI_API_KEY = "${fakeOpenAiKey}"
`,
    );
    writeFileSync(join(root, '.mcp.json'), '{ invalid json');

    const { findings } = inspectAgentConfigs(root);
    const ruleIds = new Set(findings.map((f) => f.ruleId));

    assert.ok(ruleIds.has('AR011'), 'expected unclosed TOML header finding');
    assert.ok(ruleIds.has('AR012'), 'expected missing command/url finding');
    assert.ok(ruleIds.has('AR013'), 'expected hardcoded secret finding');
    assert.ok(ruleIds.has('AR014'), 'expected invalid JSON finding');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('doctorRepository detects instruction-to-package.json script drift', () => {
  const root = makeTempRepo();
  try {
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ name: 'drift-app', scripts: { test: 'node --test' } }, null, 2),
    );
    writeFileSync(
      join(root, 'AGENTS.md'),
      '# Agents\nRun `npm run test` and `npm run verify-nonexistent`.\nDo not edit dist/.\n',
    );
    writeFileSync(join(root, 'README.md'), '# Drift App\n');
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n.env\n');

    const report = doctorRepository(root);
    const drift = report.findings.filter((f) => f.ruleId === 'AR006');
    assert.equal(drift.length, 1);
    assert.match(drift[0].message, /verify-nonexistent/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('doctorRepository scores a well-configured repo >= 90 and exports valid SARIF 2.1.0', () => {
  const root = makeTempRepo();
  try {
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ name: 'gold-repo', scripts: { test: 'node --test', check: 'node --test' } }, null, 2),
    );
    writeFileSync(join(root, 'README.md'), '# Gold Repo\nA ready repository.\n');
    writeFileSync(join(root, 'LICENSE'), 'MIT License\n');
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n.env\n');
    writeFileSync(join(root, 'CONTRIBUTING.md'), '# Contributing\nRun `npm run test`.\n');
    writeFileSync(join(root, 'SECURITY.md'), '# Security\nReport privately.\n');
    writeFileSync(join(root, 'CHANGELOG.md'), '# Changelog\n');
    writeFileSync(
      join(root, 'AGENTS.md'),
      '# AGENTS\nRun `npm run check` before finishing. Do not edit generated artifacts.\n',
    );
    mkdirSync(join(root, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(root, '.github', 'workflows', 'ci.yml'), 'name: CI\non: [push]\n');
    mkdirSync(join(root, '.codex'), { recursive: true });
    writeFileSync(
      join(root, '.codex', 'config.toml'),
      '[mcp_servers.repo]\ncommand = "node"\nargs = ["mcp-server/server.mjs"]\n',
    );

    const report = doctorRepository(root);
    assert.equal(report.score, 100);
    assert.equal(report.grade, 'A');
    assert.equal(report.summary.errors, 0);

    const md = formatDoctorMarkdown(report);
    assert.match(md, /100 \/ 100/);

    const sarif = formatDoctorSarif(report, '0.2.0');
    assert.equal(sarif.version, '2.1.0');
    assert.equal(sarif.runs[0].tool.driver.name, 'AgentReady');
    assert.equal(sarif.runs[0].results.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('doctor CLI enforces --ci and --min-score exit codes and supports json/sarif formats', () => {
  const root = makeTempRepo();
  try {
    writeFileSync(join(root, 'index.js'), 'console.log(1);\n');

    const failRun = runCli(['doctor', '--cwd', root, '--ci', '--min-score', '80']);
    assert.equal(failRun.status, 1);
    assert.match(failRun.stderr, /below minimum threshold 80/);

    const jsonRun = runCli(['score', '--cwd', root, '--format', 'json']);
    assert.equal(jsonRun.status, 0, jsonRun.stderr);
    const parsed = JSON.parse(jsonRun.stdout);
    assert.equal(typeof parsed.score, 'number');
    assert.ok(parsed.findings.length > 0);

    const sarifRun = runCli(['check', '--cwd', root, '--format', 'sarif']);
    assert.equal(sarifRun.status, 0, sarifRun.stderr);
    const sarif = JSON.parse(sarifRun.stdout);
    assert.equal(sarif.version, '2.1.0');
    assert.ok(sarif.runs[0].results.length > 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
