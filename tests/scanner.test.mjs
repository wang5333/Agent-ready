import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { scanRepository } from '../src/core/scanner.mjs';

test('scanRepository detects package scripts and important files', () => {
  const root = mkdtempSync(join(tmpdir(), 'agentready-scan-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'demo-repo',
    description: 'Demo repository',
    scripts: {
      test: 'node --test',
      build: 'tsc -p tsconfig.json',
    },
    dependencies: {
      react: '^19.0.0',
    },
  }, null, 2));
  writeFileSync(join(root, 'README.md'), '# Demo\n\nA useful project.');
  writeFileSync(join(root, 'index.ts'), "console.log('hello');");

  const scan = scanRepository(root);

  assert.equal(scan.name, 'demo-repo');
  assert.equal(scan.description, 'Demo repository');
  assert.ok(scan.languages.some((item) => item.name === 'TypeScript'));
  assert.ok(scan.frameworks.includes('React'));
  assert.ok(scan.commands.some((item) => item.command === 'npm run test'));
  assert.ok(scan.commands.some((item) => item.command === 'npm run build'));
});
