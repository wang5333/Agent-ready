import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(process.cwd());
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runNpm(args, options = {}) {
  const npmExecPath = process.env.npm_execpath;
  if (npmExecPath && existsSync(npmExecPath) && /\.(c|m)?js$/i.test(npmExecPath)) {
    return execFileSync(process.execPath, [npmExecPath, ...args], options);
  }
  return execFileSync(npmCmd, args, {
    ...options,
    shell: process.platform === 'win32',
  });
}

const tempDir = mkdtempSync(join(tmpdir(), 'agentready-pack-'));
const consumerDir = join(tempDir, 'consumer');

try {
  const packOut = runNpm(['pack', '--json', '--pack-destination', tempDir], {
    cwd: root,
    encoding: 'utf8',
  });
  const packInfo = JSON.parse(packOut);
  const entry = Array.isArray(packInfo) ? packInfo[0] : packInfo;
  if (!entry?.filename) {
    throw new Error('npm pack --json did not return a tarball filename');
  }

  const packedFiles = new Set((entry.files || []).map((f) => f.path));
  const requiredFiles = [
    'package.json',
    'README.md',
    'LICENSE',
    'action.yml',
    'bin/agentready.js',
    'src/index.mjs',
    'src/index.d.ts',
  ];
  for (const req of requiredFiles) {
    if (!packedFiles.has(req)) {
      throw new Error(`Packed tarball is missing required file: ${req}`);
    }
  }

  const forbiddenPrefixes = ['tests/', 'scripts/', '.github/', '.agentready-ci/'];
  for (const file of packedFiles) {
    if (forbiddenPrefixes.some((p) => file.startsWith(p)) || /\.env($|\.)/.test(file)) {
      throw new Error(`Packed tarball contains unexpected dev/sensitive file: ${file}`);
    }
  }

  const tarballPath = join(tempDir, entry.filename);
  mkdirSync(consumerDir, { recursive: true });
  writeFileSync(
    join(consumerDir, 'package.json'),
    JSON.stringify({ name: 'pack-consumer', private: true, type: 'module' }, null, 2),
  );

  runNpm(['install', '--offline', '--no-audit', '--no-fund', tarballPath], {
    cwd: consumerDir,
    stdio: 'inherit',
  });

  const installedPkgDir = join(consumerDir, 'node_modules', ...pkg.name.split('/'));
  const binScript = join(installedPkgDir, 'bin', 'agentready.js');
  if (!existsSync(binScript)) {
    throw new Error(`Installed CLI entrypoint not found at ${binScript}`);
  }
  if (process.platform !== 'win32' && (statSync(binScript).mode & 0o111) === 0) {
    throw new Error(`Installed CLI entrypoint is not executable: ${binScript}`);
  }

  const binDir = join(consumerDir, 'node_modules', '.bin');
  const binExt = process.platform === 'win32' ? '.cmd' : '';
  for (const binName of Object.keys(pkg.bin || {})) {
    const shimPath = join(binDir, `${binName}${binExt}`);
    if (!existsSync(shimPath)) {
      throw new Error(`Expected installed bin shim not found: ${shimPath}`);
    }
  }

  const cliVersion = execFileSync(process.execPath, [binScript, '--version'], {
    cwd: consumerDir,
    encoding: 'utf8',
  }).trim();
  if (cliVersion !== pkg.version) {
    throw new Error(`CLI --version mismatch: expected ${pkg.version}, got ${cliVersion}`);
  }

  const doctorJson = execFileSync(
    process.execPath,
    [binScript, 'doctor', '--cwd', root, '--format', 'json'],
    { cwd: consumerDir, encoding: 'utf8' },
  );
  const report = JSON.parse(doctorJson);
  if (typeof report.score !== 'number' || report.score < 80) {
    throw new Error(`Unexpected doctor score from packed CLI: ${report.score}`);
  }

  const consumerCheck = join(consumerDir, 'check-import.mjs');
  writeFileSync(
    consumerCheck,
    `import * as api from ${JSON.stringify(pkg.name)};
const required = ['doctorRepository', 'formatDoctorSarif', 'inspectAgentConfigs', 'scanRepository'];
for (const fn of required) {
  if (typeof api[fn] !== 'function') throw new Error('Missing export: ' + fn);
}
const report = api.doctorRepository(${JSON.stringify(root)});
const sarif = api.formatDoctorSarif(report);
if (sarif?.runs?.[0]?.tool?.driver?.version !== ${JSON.stringify(pkg.version)}) {
  throw new Error('SARIF version mismatch: ' + sarif?.runs?.[0]?.tool?.driver?.version);
}
`,
  );
  execFileSync(process.execPath, [consumerCheck], { cwd: consumerDir, stdio: 'inherit' });

  console.log(`pack verify ok (${entry.filename}, ${packedFiles.size} files, CLI v${cliVersion}, score ${report.score}/100)`);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
