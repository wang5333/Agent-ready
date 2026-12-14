import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { scanRepository } from '../src/core/scanner.mjs';

test('scanRepository detects package scripts and important files', () => {
  const root = mkdtempSync(join(tmpdir(), 'agentready-scan-'));
  try {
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
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('scanRepository respects pnpm lockfile and Go modules', () => {
  const root = mkdtempSync(join(tmpdir(), 'agentready-scan-pnpm-'));
  try {
    writeFileSync(join(root, 'package.json'), JSON.stringify({
      name: 'pnpm-go-repo',
      scripts: { test: 'vitest run', lint: 'eslint .' },
    }, null, 2));
    writeFileSync(join(root, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
    writeFileSync(join(root, 'go.mod'), 'module example.com/app\n\ngo 1.23\n');

    const scan = scanRepository(root);

    assert.ok(scan.packageManagers.includes('pnpm'));
    assert.ok(scan.packageManagers.includes('go'));
    assert.ok(scan.commands.some((item) => item.command === 'pnpm install'));
    assert.ok(scan.commands.some((item) => item.command === 'pnpm run test'));
    assert.ok(scan.commands.some((item) => item.command === 'go test ./...'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
