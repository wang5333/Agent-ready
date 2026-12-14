import { basename, extname, join } from 'node:path';
import { fileExists, listFiles, pickExisting, readJson, readText } from './fs.mjs';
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
  ['.toml', 'TOML'],
  ['.yml', 'YAML'],
  ['.yaml', 'YAML'],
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
  /bun\.lockb?$/,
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
  const goMod = readText(join(root, 'go.mod'));
  const makefile = readText(join(root, 'Makefile'));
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
  const packageManagers = inferPackageManagers(root, packageJson);
  const commands = inferCommands({ packageJson, packageManagers, pyproject, cargo, goMod, makefile, files });
  const dependencies = {
    ...packageJson?.dependencies,
    ...packageJson?.devDependencies,
  };

  const frameworks = inferFrameworks(dependencies, files, root);
  const docs = pickExisting(root, [
    'README.md',
    'docs',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CHANGELOG.md',
    'LICENSE',
    'AGENTS.md',
    'CLAUDE.md',
    '.cursor/rules',
    '.cursorrules',
    '.github/copilot-instructions.md',
    '.codex/config.toml',
    '.mcp.json',
    '.github/workflows',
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

function primaryJsManager(packageManagers) {
  for (const candidate of ['pnpm', 'yarn', 'bun', 'npm']) {
    if (packageManagers.includes(candidate)) return candidate;
  }
  return 'npm';
}

function formatJsCommand(manager, scriptName) {
  if (manager === 'yarn') return `yarn ${scriptName}`;
  if (manager === 'bun') return `bun run ${scriptName}`;
  if (manager === 'pnpm') return `pnpm run ${scriptName}`;
  return `npm run ${scriptName}`;
}

function inferCommands({ packageJson, packageManagers, pyproject, cargo, goMod, makefile, files }) {
  const commands = [];
  const scripts = packageJson?.scripts || {};
  const jsManager = primaryJsManager(packageManagers);

  for (const key of ['dev', 'start', 'build', 'check', 'typecheck', 'lint', 'format', 'test', 'preview']) {
    if (scripts[key]) {
      commands.push({
        name: key,
        command: formatJsCommand(jsManager, key),
        source: 'package.json',
      });
    }
  }
  if (packageJson) {
    commands.unshift({
      name: 'install',
      command: `${jsManager} install`,
      source: 'package.json',
    });
  }
  if (pyproject || files.some((file) => file.path === 'requirements.txt')) {
    const usesUv = packageManagers.includes('uv');
    commands.push({
      name: 'python-test',
      command: usesUv ? 'uv run pytest' : 'python -m pytest',
      source: usesUv ? 'uv.lock' : 'python project heuristic',
    });
  }
  if (cargo) {
    commands.push({ name: 'rust-test', command: 'cargo test', source: 'Cargo.toml' });
  }
  if (goMod) {
    commands.push({ name: 'go-test', command: 'go test ./...', source: 'go.mod' });
  }
  if (makefile && /^test\s*:/m.test(makefile)) {
    commands.push({ name: 'make-test', command: 'make test', source: 'Makefile' });
  }
  if (files.some((file) => file.path.endsWith('.sln'))) {
    commands.push({ name: 'dotnet-test', command: 'dotnet test', source: '.sln heuristic' });
  }
  return dedupeBy(commands, (item) => item.command);
}

function inferFrameworks(dependencies, files, root) {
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
  add('MCP SDK', deps.has('@modelcontextprotocol/sdk'));

  const hasCocosHint = fileExists(root, 'settings/v2') || files
    .filter((file) => file.path.startsWith('assets/') && file.path.endsWith('.ts'))
    .slice(0, 15)
    .some((file) => readText(file.fullPath).includes("from 'cc'"));
  add('Cocos Creator', hasCocosHint);

  add('Python', files.some((file) => file.path.endsWith('.py')));
  add('Rust', files.some((file) => file.path === 'Cargo.toml'));
  add('Go', files.some((file) => file.path === 'go.mod'));

  return [...new Set(frameworks)];
}

function inferPackageManagers(root, packageJson) {
  const managers = [];
  const declared = String(packageJson?.packageManager || '').toLowerCase();
  if (fileExists(root, 'pnpm-lock.yaml') || declared.startsWith('pnpm@')) managers.push('pnpm');
  if (fileExists(root, 'yarn.lock') || declared.startsWith('yarn@')) managers.push('yarn');
  if (fileExists(root, 'bun.lockb') || fileExists(root, 'bun.lock') || declared.startsWith('bun@')) managers.push('bun');
  if (packageJson) managers.push('npm');
  if (fileExists(root, 'uv.lock')) managers.push('uv');
  if (fileExists(root, 'pyproject.toml')) managers.push('python');
  if (fileExists(root, 'Cargo.toml')) managers.push('cargo');
  if (fileExists(root, 'go.mod')) managers.push('go');
  return [...new Set(managers)];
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
    /^\.codex\/config\.toml$/,
    /^\.mcp\.json$/,
    /^\.github\/workflows\//,
    /^README\.md$/,
    /^package\.json$/,
    /^pyproject\.toml$/,
    /^Cargo\.toml$/,
    /^go\.mod$/,
  ].some((pattern) => pattern.test(path));
}

function extractReadmeDescription(readme) {
  const line = readme
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item && !item.startsWith('#') && !item.startsWith('[') && !item.startsWith('!'));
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
