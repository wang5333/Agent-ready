import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (/\.m?js$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const targets = [join('bin', 'agentready.js'), ...walk('src'), ...walk('tests'), ...walk('scripts')];
for (const file of targets) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}
console.log(`syntax ok (${targets.length} files)`);
