import { basename, extname, join } from 'node:path';
import { listFiles, pickExisting, readJson, readText } from './fs.mjs';
import { getGitInfo } from './git.mjs';

const LANGUAGE_EXTENSIONS = new Map([
  ['.js', 'JavaScript'],
  ['.mjs', 'JavaScript'],
  ['.cjs', 'JavaScript'],
  ['.ts', 'TypeScript'],
  ['.tsx', 'TypeScript'],
  ['.jsx', 'JavaScript'],
  ['.py', 'Python'],
  ['.go', 'Go'],
  ['.rs', 'Rust'],
  ['.java', 'Java'],
  ['.cs', 'C#'],
  ['.cpp', 'C++'],
  ['.cc', 'C++'],
  ['.c', 'C'],
  ['.h', 'C/C++ Header'],
  ['.hpp', 'C++ Header'],
  ['.vue', 'Vue'],
  ['.svelte', 'Svelte'],
  ['.html', 'HTML'],
  ['.css', 'CSS'],
  ['.scss', 'SCSS'],
  ['.md', 'Markdown'],
  ['.json', 'JSON'],
]);

const GENERATED_PATTERNS = [
  /^dist\//,
  /^build\//,
  /^coverage\//,
  /^node_modules\//,
  /^target\//,
  /^library\//,
  /^temp\//,
  /^\.next\//,
  /^\.nuxt\//,
  /package-lock\.json$/,
  /pnpm-lock\.yaml$/,
  /yarn\.lock$/,
];

const RISKY_PATTERNS = [
  /^migrations?\//,
  /^db\//,
  /^database\//,
  /^infra\//,
  /^deploy\//,
  /^scripts?\//,
  /^assets?\//,
  /^public\//,
  /^static\//,
  /\.env$/,
  /\.pem$/,
  /\.key$/,
  /\.sqlite$/,
  /\.db$/,
];

export function scanRepository(root) {
  const files = listFiles(root);
  const packageJson = readJson(join(root, 'package.json'));
  const pyproject = readText(join(root, 'pyproject.toml'));
  const cargo = readText(join(root, 'Cargo.toml'));
  const readme = readText(join(root, 'README.md')) || readText(join(root, 'readme.md'));
  const git = getGitInfo(root);

  const languageCounts = new Map();
  for (const file of files) {
    const language = LANGUAGE_EXTENSIONS.get(extname(file.path).toLowerCase());
    if (language) {
      languageCounts.set(language, (languageCounts.get(language) || 0) + 1);
    }
  }

  const languages = [...languageCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));

  const scripts = packageJson?.scripts || {};
  const commands = inferCommands({ packageJson, pyproject, cargo, files });
  const dependencies = {
    ...packageJson?.dependencies,
    ...packageJson?.devDependencies,
  };

  const frameworks = inferFrameworks(dependencies, files);
  const packageManagers = inferPackageManagers(root);
  const docs = pickExisting(root, [
    'README.md',
    'docs',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
    'LICENSE',
    'AGENTS.md',
    'CLAUDE.md',
    '.cursor/rules',
  ]);

  const importantFiles = files
    .filter((file) => isImportant(file.path))
    .slice(0, 80)
    .map((file) => file.path);

  const riskyPaths = files
    .map((file) => file.path)
    .filter((path) => RISKY_PATTERNS.some((pattern) => pattern.test(path)))
    .slice(0, 80);

  const generatedPaths = files
    .map((file) => file.path)
    .filter((path) => GENERATED_PATTERNS.some((pattern) => pattern.test(path)))
    .slice(0, 80);

  return {
    root,
    name: packageJson?.name || basename(root),
    description: packageJson?.description || extractReadmeDescription(readme),
    languages,
    frameworks,
    packageManagers,
    commands,
    scripts,
    docs,
    importantFiles,
    riskyPaths,
    generatedPaths,
    files,
    git,
  };
}

function inferCommands({ packageJson, pyproject, cargo, files }) {
  const commands = [];
  const scripts = packageJson?.scripts || {};
  for (const key of ['install', 'dev', 'start', 'build', 'check', 'typecheck', 'lint', 'test', 'preview']) {
    if (key === 'install') continue;
    if (scripts[key]) {
      commands.push({ name: key, command: `npm run ${key}`, source: 'package.json' });
    }
  }
  if (packageJson) {
    commands.unshift({ name: 'install', command: 'npm install', source: 'package.json' });
  }
  if (pyproject || files.some((file) => file.path === 'requirements.txt')) {
    commands.push({ name: 'python-test', command: 'python -m pytest', source: 'python project heuristic' });
  }
  if (cargo) {
    commands.push({ name: 'rust-test', command: 'cargo test', source: 'Cargo.toml' });
  }
  if (files.some((file) => file.path.endsWith('.sln'))) {
    commands.push({ name: 'dotnet-test', command: 'dotnet test', source: '.sln heuristic' });
  }
  return dedupeBy(commands, (item) => item.command);
}

function inferFrameworks(dependencies, files) {
  const deps = new Set(Object.keys(dependencies || {}));
  const frameworks = [];
  const add = (name, condition) => {
    if (condition) frameworks.push(name);
  };

  add('React', deps.has('react'));
  add('Next.js', deps.has('next'));
  add('Vue', deps.has('vue'));
  add('Vite', deps.has('vite'));
  add('Svelte', deps.has('svelte'));
  add('Express', deps.has('express'));
  add('Fastify', deps.has('fastify'));
  add('Cocos Creator', files.some((file) => file.path.endsWith('.ts') && readText(file.fullPath).includes("from 'cc'")));
  add('Python', files.some((file) => file.path.endsWith('.py')));
  add('Rust', files.some((file) => file.path === 'Cargo.toml'));

  return [...new Set(frameworks)];
}

function inferPackageManagers(root) {
  const managers = [];
  if (readJson(join(root, 'package.json'))) managers.push('npm');
  if (readText(join(root, 'pnpm-lock.yaml'))) managers.push('pnpm');
  if (readText(join(root, 'yarn.lock'))) managers.push('yarn');
  if (readText(join(root, 'bun.lockb'))) managers.push('bun');
  if (readText(join(root, 'pyproject.toml'))) managers.push('python');
  if (readText(join(root, 'Cargo.toml'))) managers.push('cargo');
  return managers;
}

function isImportant(path) {
  return [
    /^src\//,
    /^app\//,
    /^lib\//,
    /^packages\//,
    /^assets\//,
    /^tests?\//,
    /^tools?\//,
    /^scripts?\//,
    /^web-preview\//,
    /^README\.md$/,
    /^package\.json$/,
    /^pyproject\.toml$/,
    /^Cargo\.toml$/,
  ].some((pattern) => pattern.test(path));
}

function extractReadmeDescription(readme) {
  const line = readme
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item && !item.startsWith('#') && !item.startsWith('['));
  return line || '';
}

function dedupeBy(items, keyFn) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const key = keyFn(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}
