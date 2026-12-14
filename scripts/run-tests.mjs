import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const testFiles = readdirSync('tests')
  .filter((name) => /\.test\.m?js$/.test(name))
  .sort()
  .map((name) => join('tests', name));

if (!testFiles.length) {
  console.error('No test files found under tests/');
  process.exit(1);
}

const result = spawnSync(process.execPath, ['--test', ...testFiles], {
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
