import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

export const DEFAULT_EXCLUDES = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'vendor',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  'target',
  '__pycache__',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
]);

export function readText(filePath, fallback = '') {
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    return fallback;
  }
}

export function readJson(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function ensureDir(dirPath) {
  mkdirSync(dirPath, { recursive: true });
}

export function writeText(filePath, content) {
  ensureDir(dirname(filePath));
  writeFileSync(filePath, content.endsWith('\n') ? content : `${content}\n`, 'utf8');
}

export function listFiles(root, options = {}) {
  const rootPath = resolve(root);
  const maxFiles = options.maxFiles ?? 5000;
  const excludes = new Set([...(options.excludes || []), ...DEFAULT_EXCLUDES]);
  const files = [];

  function walk(current) {
    if (files.length >= maxFiles) return;
    let entries = [];
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (files.length >= maxFiles) return;
      if (entry.name.startsWith('.') && excludes.has(entry.name)) continue;
      if (excludes.has(entry.name)) continue;

      const fullPath = join(current, entry.name);
      const rel = relative(rootPath, fullPath).split(sep).join('/');

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        let size = 0;
        try {
          size = statSync(fullPath).size;
        } catch {
          size = 0;
        }
        files.push({ path: rel, fullPath, size });
      }
    }
  }

  walk(rootPath);
  return files;
}

export function fileExists(root, relativePath) {
  return existsSync(join(root, relativePath));
}

export function pickExisting(root, candidates) {
  return candidates.filter((candidate) => fileExists(root, candidate));
}

export function normalizePath(pathValue) {
  return pathValue.split(sep).join('/');
}
