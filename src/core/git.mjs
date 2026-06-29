import { spawnSync } from 'node:child_process';

export function runGit(root, args) {
  const result = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    shell: false,
  });

  if (result.status !== 0) {
    return '';
  }

  return (result.stdout || '').trim();
}

export function getGitInfo(root) {
  return {
    branch: runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD']) || 'unknown',
    remote: runGit(root, ['remote', 'get-url', 'origin']) || '',
    status: runGit(root, ['status', '--short']) || '',
    latestCommits: runGit(root, ['log', '--oneline', '-n', '12'])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    diffNameOnly: runGit(root, ['diff', '--name-only'])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    stagedNameOnly: runGit(root, ['diff', '--cached', '--name-only'])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  };
}

export function getDiffStat(root) {
  return runGit(root, ['diff', '--stat']) || runGit(root, ['diff', '--cached', '--stat']) || '';
}
