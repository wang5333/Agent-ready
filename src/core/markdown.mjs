export function heading(title, level = 2) {
  return `${'#'.repeat(level)} ${title}`;
}

export function bullet(items, fallback = '- None detected / 未检测到') {
  const clean = items.filter(Boolean);
  if (clean.length === 0) return fallback;
  return clean.map((item) => `- ${item}`).join('\n');
}

export function table(headers, rows) {
  const head = `| ${headers.join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${row.join(' | ')} |`).join('\n');
  return [head, sep, body].filter(Boolean).join('\n');
}

export function codeBlock(content, lang = '') {
  return `\`\`\`${lang}\n${content.trim()}\n\`\`\``;
}

export function formatCommands(commands) {
  if (!commands.length) return '- No command detected. Add project-specific commands manually.\n- 未检测到命令，请手动补充项目命令。';
  return commands.map((item) => `- \`${item.command}\` (${item.name}, ${item.source})`).join('\n');
}

export function nowIso() {
  return new Date().toISOString();
}
