import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const cli = join(process.cwd(), 'bin', 'agentready.js');

test('generated MCP server speaks JSON-RPC 2.0, ignores notifications, and enforces path & secret boundaries', () => {
  const root = mkdtempSync(join(tmpdir(), 'agentready-mcp-'));
  try {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'mcp-demo', scripts: { test: 'node --test' } }));
    writeFileSync(join(root, 'README.md'), '# MCP Demo\nUniqueSearchNeedle\n');
    writeFileSync(join(root, 'AGENTS.md'), '# Agents\nRun tests.\n');
    writeFileSync(join(root, '.env'), 'SECRET_TOKEN=super-secret\n');

    const gen = spawnSync(process.execPath, [cli, 'mcp', '--cwd', root], { encoding: 'utf8' });
    assert.equal(gen.status, 0, gen.stderr);

    const serverPath = join(root, 'mcp-server', 'server.mjs');
    const requests = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      // Notification (no id): must NOT trigger a JSON-RPC error response
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'ping' },
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_repo_files', arguments: {} } },
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'search_repo', arguments: { query: 'UniqueSearchNeedle' } } },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'read_repo_file', arguments: { path: 'README.md' } } },
      { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'read_repo_file', arguments: { path: '.env' } } },
      { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'read_repo_file', arguments: { path: '../outside.txt' } } },
    ];

    const proc = spawnSync(process.execPath, [serverPath], {
      env: { ...process.env, AGENTREADY_REPO_ROOT: root },
      input: requests.map((r) => JSON.stringify(r)).join('\n') + '\n',
      encoding: 'utf8',
    });
    assert.equal(proc.status, 0, proc.stderr);

    const responses = proc.stdout
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));

    // Exactly 8 responses for 8 requests (0 responses for the notification)
    assert.equal(responses.length, 8);
    assert.equal(responses[0].result.serverInfo.name, 'agentready-project-mcp');
    assert.deepEqual(responses[1].result, {});
    assert.equal(responses[2].result.tools.length, 4);

    const listed = JSON.parse(responses[3].result.content[0].text);
    assert.ok(listed.files.includes('README.md'));
    assert.ok(!listed.files.includes('.env'), '.env must be hidden from list_repo_files');

    const searched = JSON.parse(responses[4].result.content[0].text);
    assert.equal(searched.count, 1);
    assert.equal(searched.matches[0].file, 'README.md');

    assert.match(responses[5].result.content[0].text, /UniqueSearchNeedle/);
    assert.equal(responses[6].result.isError, true, '.env must be blocked by read_repo_file');
    assert.equal(responses[7].result.isError, true, 'path traversal must be blocked');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
