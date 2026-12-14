import { join } from 'node:path';
import { ensureDir, writeText } from '../core/fs.mjs';
import { codeBlock, heading, nowIso } from '../core/markdown.mjs';
import { getOutputRoot, getScan } from './shared.mjs';

export async function commandMcp(context) {
  const scan = getScan(context);
  const out = join(getOutputRoot(context), 'mcp-server');

  if (!context.write) {
    console.log(renderReadme(scan));
    return;
  }

  ensureDir(out);
  writeText(join(out, 'package.json'), renderPackage(scan));
  writeText(join(out, 'server.mjs'), renderServer());
  writeText(join(out, 'README.md'), renderReadme(scan));
  console.log(`wrote ${out}`);
}

function renderPackage(scan) {
  return JSON.stringify({
    name: `${sanitizePackageName(scan.name)}-mcp-server`,
    version: '0.2.0',
    type: 'module',
    private: true,
    description: `Project-local MCP stdio server for ${scan.name}`,
    scripts: {
      start: 'node server.mjs',
      check: 'node --check server.mjs',
      test: 'npm run check',
    },
    engines: {
      node: '>=18',
    },
  }, null, 2);
}

function renderServer() {
  return `#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const rawRoot = resolve(process.env.AGENTREADY_REPO_ROOT || process.cwd());
const repoRoot = existsSync(rawRoot) ? realpathSync(rawRoot) : rawRoot;
const MAX_READ_BYTES = 128 * 1024;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', '.next', 'target', '__pycache__']);
const BLOCKED_BASENAMES = [/^\\.env(?:\\.|$)/i, /\\.(?:pem|key|p12)$/i];

function send(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\\n');
}

function sendError(id, code, message) {
  if (id === undefined || id === null) return;
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\\n');
}

function sendToolResult(id, text, isError = false) {
  send(id, {
    content: [{ type: 'text', text }],
    ...(isError ? { isError: true } : {}),
  });
}

function isBlockedRelativePath(rel) {
  const segments = rel.split('/').filter(Boolean);
  if (segments.includes('.git')) return true;
  const base = segments[segments.length - 1] || '';
  if (/^\\.env\\.(?:example|sample|template|dist)$/i.test(base)) return false;
  return BLOCKED_BASENAMES.some((pattern) => pattern.test(base));
}

function safePath(inputPath) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) return null;
  const candidate = resolve(repoRoot, inputPath);
  const rel = relative(repoRoot, candidate).split(sep).join('/');
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  if (isBlockedRelativePath(rel)) return null;
  if (!existsSync(candidate)) return null;

  const realTarget = realpathSync(candidate);
  const realRel = relative(repoRoot, realTarget).split(sep).join('/');
  if (!realRel || realRel.startsWith('..') || isAbsolute(realRel)) return null;
  if (isBlockedRelativePath(realRel)) return null;

  return { fullPath: realTarget, relativePath: realRel };
}

function walkRepoFiles(prefix = '', limit = 200) {
  const results = [];
  const cap = Math.max(1, Math.min(Number(limit) || 200, 1000));
  const normalizedPrefix = String(prefix || '').replace(/^\\.?\\/+/, '');

  function visit(dir) {
    if (results.length >= cap) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (results.length >= cap) return;
      if (SKIP_DIRS.has(entry.name)) continue;

      const full = join(dir, entry.name);
      const rel = relative(repoRoot, full).split(sep).join('/');
      if (isBlockedRelativePath(rel)) continue;

      if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        if (!normalizedPrefix || rel.startsWith(normalizedPrefix)) {
          results.push(rel);
        }
      }
    }
  }

  visit(repoRoot);
  return results;
}

function searchRepo(query, maxMatches = 30) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return [];
  const cap = Math.max(1, Math.min(Number(maxMatches) || 30, 100));
  const files = walkRepoFiles('', 500);
  const matches = [];

  for (const rel of files) {
    if (matches.length >= cap) break;
    const full = join(repoRoot, rel);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.size > MAX_READ_BYTES) continue;

    let content;
    try {
      content = readFileSync(full, 'utf8');
    } catch {
      continue;
    }
    if (content.includes('\\u0000')) continue;

    const lines = content.split(/\\r?\\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(needle)) {
        matches.push({ file: rel, line: i + 1, text: lines[i].trim().slice(0, 200) });
        if (matches.length >= cap) break;
      }
    }
  }
  return matches;
}

function repoContext() {
  const files = ['AGENTS.md', 'CLAUDE.md', 'AI_CONTEXT.md', 'MEMORY.md', 'README.md']
    .filter((file) => existsSync(join(repoRoot, file)))
    .map((file) => ({ file, content: readFileSync(join(repoRoot, file), 'utf8').slice(0, 8000) }));
  return { repoRoot, files };
}

async function handle(message) {
  if (!message || typeof message !== 'object') return;
  const { id, method, params } = message;

  // Per JSON-RPC 2.0 / MCP spec, notifications omit \`id\` and must not receive a response.
  if (id === undefined) {
    return;
  }

  if (method === 'initialize') {
    send(id, {
      protocolVersion: '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'agentready-project-mcp', version: '0.2.0' },
    });
    return;
  }

  if (method === 'ping') {
    send(id, {});
    return;
  }

  if (method === 'tools/list') {
    send(id, {
      tools: [
        {
          name: 'repo_context',
          description: 'Return AGENTS.md, CLAUDE.md, AI_CONTEXT.md, MEMORY.md, and README snippets.',
          inputSchema: { type: 'object', properties: {} },
        },
        {
          name: 'read_repo_file',
          description: 'Safely read a UTF-8 file inside the repository root (blocks traversal and secret files).',
          inputSchema: {
            type: 'object',
            properties: { path: { type: 'string', description: 'Relative path inside the repository.' } },
            required: ['path'],
          },
        },
        {
          name: 'list_repo_files',
          description: 'List repository files while skipping .git, node_modules, and build directories.',
          inputSchema: {
            type: 'object',
            properties: {
              prefix: { type: 'string', description: 'Optional relative path prefix filter.' },
              limit: { type: 'number', description: 'Maximum files to return (default 200, max 1000).' },
            },
          },
        },
        {
          name: 'search_repo',
          description: 'Case-insensitive substring search across repository text files.',
          inputSchema: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Search string.' },
              limit: { type: 'number', description: 'Maximum matches to return (default 30, max 100).' },
            },
            required: ['query'],
          },
        },
      ],
    });
    return;
  }

  if (method === 'tools/call') {
    if (params?.name === 'repo_context') {
      sendToolResult(id, JSON.stringify(repoContext(), null, 2));
      return;
    }

    if (params?.name === 'read_repo_file') {
      const target = safePath(params?.arguments?.path);
      if (!target) {
        sendToolResult(id, 'Path is outside repository, blocked for safety, or does not exist.', true);
        return;
      }
      const stat = statSync(target.fullPath);
      if (!stat.isFile()) {
        sendToolResult(id, 'Target path is not a regular file.', true);
        return;
      }
      if (stat.size > MAX_READ_BYTES) {
        sendToolResult(id, \`File exceeds \${MAX_READ_BYTES} byte read cap.\`, true);
        return;
      }
      sendToolResult(id, readFileSync(target.fullPath, 'utf8'));
      return;
    }

    if (params?.name === 'list_repo_files') {
      const files = walkRepoFiles(params?.arguments?.prefix, params?.arguments?.limit);
      sendToolResult(id, JSON.stringify({ count: files.length, files }, null, 2));
      return;
    }

    if (params?.name === 'search_repo') {
      const query = params?.arguments?.query;
      if (typeof query !== 'string' || !query.trim()) {
        sendToolResult(id, 'Provide a non-empty search query.', true);
        return;
      }
      const matches = searchRepo(query, params?.arguments?.limit);
      sendToolResult(id, JSON.stringify({ query, count: matches.length, matches }, null, 2));
      return;
    }

    sendToolResult(id, \`Unknown tool: \${params?.name}\`, true);
    return;
  }

  sendError(id, -32601, \`Unsupported method: \${method}\`);
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf('\\n')) !== -1) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    try {
      handle(JSON.parse(line));
    } catch (error) {
      sendError(null, -32700, error.message);
    }
  }
});
`;
}

function renderReadme(scan) {
  const pkgSlug = sanitizePackageName(scan.name);
  return `${heading('MCP Server Starter / MCP 服务模板', 1)}

Generated by AgentReady on ${nowIso()} for \`${scan.name}\`.

This is a dependency-free, JSON-RPC 2.0 compliant project-local MCP stdio server with symlink-safe path boundaries and secret-file protection.

## Start / 启动

\`\`\`bash
cd mcp-server
npm test
AGENTREADY_REPO_ROOT=.. npm start
\`\`\`

## Register with OpenAI Codex CLI (\`.codex/config.toml\`)

${codeBlock(`[mcp_servers.${pkgSlug.replace(/[^a-z0-9_]+/g, '_')}]
command = "node"
args = ["mcp-server/server.mjs"]

[mcp_servers.${pkgSlug.replace(/[^a-z0-9_]+/g, '_')}.env]
AGENTREADY_REPO_ROOT = "."`, 'toml')}

## Tools / 工具

- \`repo_context\`: returns \`AGENTS.md\`, \`CLAUDE.md\`, \`AI_CONTEXT.md\`, \`MEMORY.md\`, and \`README.md\` snippets.
- \`read_repo_file\`: safely reads a UTF-8 file inside the repository root (blocks traversal, symlinks outside root, \`.git/\`, and \`.env\`/\`.pem\`/\`.key\` secrets).
- \`list_repo_files\`: lists repository files while skipping build and vendor directories.
- \`search_repo\`: deterministic case-insensitive search across repository text files.
`;
}

function sanitizePackageName(name) {
  return String(name || 'repo')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'repo';
}
