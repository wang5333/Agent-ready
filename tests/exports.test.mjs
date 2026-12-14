import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as api from '../src/index.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

test('public ESM exports match src/index.d.ts declarations', () => {
  const dts = readFileSync(join(root, 'src', 'index.d.ts'), 'utf8');
  const declared = [...dts.matchAll(/^export function ([A-Za-z0-9_]+)\(/gm)].map((m) => m[1]).sort();
  const actual = Object.keys(api).sort();

  assert.deepEqual(actual, declared);
  for (const name of actual) {
    assert.equal(typeof api[name], 'function', `Expected export ${name} to be a function`);
  }
});

test('package.json declares package name, bins, types, exports, files, and publishConfig cleanly', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

  assert.equal(pkg.name, 'agents-ready');
  assert.equal(pkg.bin['agents-ready'], 'bin/agentready.js');
  assert.equal(pkg.bin.agentready, 'bin/agentready.js');
  assert.equal(pkg.types, './src/index.d.ts');
  assert.deepEqual(pkg.exports['.'], {
    types: './src/index.d.ts',
    import: './src/index.mjs',
  });
  assert.equal(pkg.exports['./package.json'], './package.json');
  assert.equal(pkg.publishConfig?.access, 'public');
  assert.equal(pkg.publishConfig?.provenance, true);
  assert.ok(pkg.files.includes('src'));
  assert.ok(pkg.files.includes('bin'));
});

test('formatDoctorSarif defaults to package.json version', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const report = api.doctorRepository(root);
  const sarif = api.formatDoctorSarif(report);

  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].tool.driver.version, pkg.version);
});

test('action.yml metadata satisfies GitHub Marketplace limits', () => {
  const action = readFileSync(join(root, 'action.yml'), 'utf8');
  const match = action.match(/^description:\s*['"]?(.+?)['"]?\s*$/m);
  assert.ok(match, 'action.yml must declare a description');
  assert.ok(match[1].length < 125, `action.yml description must be < 125 chars, got ${match[1].length}`);
});
