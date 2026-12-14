import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SECRET_PATTERNS = [
  { name: 'OpenAI API key', regex: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/ },
  { name: 'GitHub token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { name: 'GitHub fine-grained PAT', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Anthropic API key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
];

export const MCP_JSON_CANDIDATES = [
  '.mcp.json',
  '.cursor/mcp.json',
  '.vscode/mcp.json',
];

export const CODEX_TOML_CANDIDATES = [
  '.codex/config.toml',
];

export function detectSecrets(content) {
  const hits = [];
  const lines = String(content || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#/.test(line)) continue;
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(line)) {
        hits.push({ type: pattern.name, line: i + 1 });
      }
    }
  }
  return hits;
}

/**
 * Lightweight, zero-dependency parser for Codex `.codex/config.toml` MCP server tables.
 * Supports both unquoted `[mcp_servers.my_server]` and quoted `[mcp_servers."my-server"]` headers,
 * as well as sub-tables like `[mcp_servers.my_server.env]`.
 */
export function parseCodexToml(content) {
  const servers = new Map();
  const syntaxErrors = [];
  const lines = String(content || '').split(/\r?\n/);

  let currentSection = null;
  let currentServer = null;
  let currentSubTable = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const trimmed = stripTomlComment(lines[idx]).trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('[')) {
      if (!trimmed.endsWith(']')) {
        syntaxErrors.push({ line: lineNum, message: `Unclosed TOML table header: ${trimmed}` });
        currentSection = null;
        currentServer = null;
        currentSubTable = null;
        continue;
      }

      const rawHeader = trimmed.replace(/^\[+/, '').replace(/\]+$/, '').trim();
      const parts = splitTomlHeader(rawHeader);
      if (!parts || parts.length === 0) {
        syntaxErrors.push({ line: lineNum, message: `Invalid TOML table header: ${trimmed}` });
        currentSection = null;
        currentServer = null;
        currentSubTable = null;
        continue;
      }

      currentSection = parts[0];
      if (parts[0] === 'mcp_servers' && parts.length >= 2) {
        const serverName = parts[1];
        if (!servers.has(serverName)) {
          servers.set(serverName, {
            name: serverName,
            line: lineNum,
            command: null,
            url: null,
            args: null,
            enabled: true,
            envKeys: [],
          });
        }
        currentServer = servers.get(serverName);
        currentSubTable = parts[2] || null;
      } else {
        currentServer = null;
        currentSubTable = null;
      }
      continue;
    }

    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) {
      if (!trimmed.endsWith('}') && !trimmed.endsWith(']') && !trimmed.endsWith(',')) {
        syntaxErrors.push({ line: lineNum, message: `Expected key = value assignment: ${trimmed}` });
      }
      continue;
    }

    const key = unquoteTomlKey(trimmed.slice(0, eqIdx).trim());
    const rawValue = trimmed.slice(eqIdx + 1).trim();

    if (currentServer) {
      if (currentSubTable === 'env') {
        currentServer.envKeys.push(key);
      } else if (!currentSubTable) {
        if (key === 'command') {
          currentServer.command = unquoteTomlString(rawValue);
        } else if (key === 'url') {
          currentServer.url = unquoteTomlString(rawValue);
        } else if (key === 'args') {
          currentServer.args = rawValue;
        } else if (key === 'enabled') {
          currentServer.enabled = rawValue !== 'false';
        }
      }
    }
  }

  return {
    servers: [...servers.values()],
    syntaxErrors,
  };
}

export function inspectAgentConfigs(root) {
  const configs = [];
  const findings = [];

  for (const relPath of CODEX_TOML_CANDIDATES) {
    const fullPath = join(root, relPath);
    if (!existsSync(fullPath)) continue;

    let content = '';
    try {
      content = readFileSync(fullPath, 'utf8');
    } catch (error) {
      findings.push({
        ruleId: 'AR010',
        severity: 'error',
        category: 'codex_mcp',
        file: relPath,
        message: `Unable to read ${relPath}: ${error.message}`,
        remediation: `Check file permissions and UTF-8 encoding for ${relPath}.`,
      });
      continue;
    }

    const parsed = parseCodexToml(content);
    configs.push({ path: relPath, type: 'codex-toml', servers: parsed.servers });

    for (const err of parsed.syntaxErrors) {
      findings.push({
        ruleId: 'AR011',
        severity: 'error',
        category: 'codex_mcp',
        file: relPath,
        line: err.line,
        message: `${relPath}:${err.line} — ${err.message}`,
        remediation: 'Fix the TOML syntax so Codex CLI can load project configuration cleanly.',
      });
    }

    for (const server of parsed.servers) {
      if (!server.command && !server.url) {
        findings.push({
          ruleId: 'AR012',
          severity: 'error',
          category: 'codex_mcp',
          file: relPath,
          line: server.line,
          message: `Codex MCP server "${server.name}" in ${relPath}:${server.line} defines neither \`command\` nor \`url\`.`,
          remediation: `Add \`command = "..."\` (stdio) or \`url = "https://..."\` (HTTP) under [mcp_servers.${server.name}].`,
        });
      }
    }

    for (const secret of detectSecrets(content)) {
      findings.push({
        ruleId: 'AR013',
        severity: 'error',
        category: 'codex_mcp',
        file: relPath,
        line: secret.line,
        message: `Potential hardcoded ${secret.type} detected in ${relPath}:${secret.line}.`,
        remediation: 'Remove plaintext credentials from tracked config files and pass secrets via environment variables.',
      });
    }
  }

  for (const relPath of MCP_JSON_CANDIDATES) {
    const fullPath = join(root, relPath);
    if (!existsSync(fullPath)) continue;

    let content = '';
    try {
      content = readFileSync(fullPath, 'utf8');
    } catch (error) {
      findings.push({
        ruleId: 'AR010',
        severity: 'error',
        category: 'codex_mcp',
        file: relPath,
        message: `Unable to read ${relPath}: ${error.message}`,
        remediation: `Check file permissions for ${relPath}.`,
      });
      continue;
    }

    for (const secret of detectSecrets(content)) {
      findings.push({
        ruleId: 'AR013',
        severity: 'error',
        category: 'codex_mcp',
        file: relPath,
        line: secret.line,
        message: `Potential hardcoded ${secret.type} detected in ${relPath}:${secret.line}.`,
        remediation: 'Use environment variable placeholders instead of committing raw API keys in MCP JSON files.',
      });
    }

    let json;
    try {
      json = JSON.parse(content);
    } catch (error) {
      findings.push({
        ruleId: 'AR014',
        severity: 'error',
        category: 'codex_mcp',
        file: relPath,
        message: `Invalid JSON in ${relPath}: ${error.message}`,
        remediation: `Fix JSON syntax in ${relPath}.`,
      });
      continue;
    }

    const serverMap = json?.mcpServers || json?.servers;
    if (!serverMap || typeof serverMap !== 'object' || Array.isArray(serverMap)) {
      findings.push({
        ruleId: 'AR015',
        severity: 'warning',
        category: 'codex_mcp',
        file: relPath,
        message: `${relPath} does not contain an \`mcpServers\` or \`servers\` object.`,
        remediation: 'Define MCP servers under a top-level `mcpServers` (or `servers` for VS Code) object.',
      });
      configs.push({ path: relPath, type: 'mcp-json', servers: [] });
      continue;
    }

    const servers = [];
    for (const [name, entry] of Object.entries(serverMap)) {
      const validEntry = entry && typeof entry === 'object' && !Array.isArray(entry);
      const command = validEntry && typeof entry.command === 'string' && entry.command.trim() ? entry.command.trim() : null;
      const url = validEntry && typeof entry.url === 'string' && entry.url.trim() ? entry.url.trim() : null;
      servers.push({ name, command, url });
      if (!command && !url) {
        findings.push({
          ruleId: 'AR012',
          severity: 'error',
          category: 'codex_mcp',
          file: relPath,
          message: `MCP server "${name}" in ${relPath} defines neither \`command\` nor \`url\`.`,
          remediation: `Provide a valid \`command\` or \`url\` property for MCP server "${name}".`,
        });
      }
    }

    configs.push({ path: relPath, type: 'mcp-json', servers });
  }

  return { configs, findings };
}

function stripTomlComment(line) {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inDouble) {
      escaped = true;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (ch === '#' && !inSingle && !inDouble) {
      return line.slice(0, i);
    }
  }
  return line;
}

function splitTomlHeader(raw) {
  const parts = [];
  let current = '';
  let quote = null;
  let escaped = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (quote) {
      if (ch === '\\' && quote === '"') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        quote = null;
        continue;
      }
      current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '.') {
      const part = current.trim();
      if (!part) return null;
      parts.push(part);
      current = '';
      continue;
    }
    current += ch;
  }

  if (quote) return null;
  const last = current.trim();
  if (!last) return null;
  parts.push(last);
  return parts;
}

function unquoteTomlKey(key) {
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    return key.slice(1, -1);
  }
  return key;
}

function unquoteTomlString(raw) {
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1).trim() || null;
  }
  return raw || null;
}
