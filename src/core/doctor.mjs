import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectAgentConfigs } from './codex-mcp.mjs';
import { fileExists, readJson, readText } from './fs.mjs';
import { heading, nowIso, table } from './markdown.mjs';
import { scanRepository } from './scanner.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PACKAGE_VERSION = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')).version;

const STANDARD_INSTRUCTION_PATHS = [
  'AGENTS.md',
  'CLAUDE.md',
  '.cursorrules',
  '.github/copilot-instructions.md',
];

const BUILTIN_SCRIPT_NAMES = new Set([
  'test',
  'start',
  'stop',
  'restart',
  'install',
  'ci',
  'publish',
  'pack',
  'version',
  'audit',
  'outdated',
  'update',
  'run',
  'exec',
  'dlx',
  'create',
  'init',
  'add',
  'remove',
  'help',
]);

export function discoverInstructionFiles(root, scan) {
  const found = new Map();

  for (const relPath of STANDARD_INSTRUCTION_PATHS) {
    const content = readText(join(root, relPath));
    if (content.trim()) {
      found.set(relPath, content);
    }
  }

  for (const file of scan.files) {
    if (found.has(file.path)) continue;
    const depth = file.path.split('/').length - 1;
    const isNestedAgents = depth <= 3 && /(?:^|\/)AGENTS\.md$/i.test(file.path);
    const isCursorRule = /^\.cursor\/rules\/[^/]+\.(?:mdc|md)$/i.test(file.path);
    if (isNestedAgents || isCursorRule) {
      const content = readText(file.fullPath);
      if (content.trim()) {
        found.set(file.path, content);
      }
    }
  }

  return [...found.entries()].map(([path, content]) => ({ path, content }));
}

export function extractReferencedScripts(content) {
  const refs = new Set();
  const text = String(content || '');

  // Match `npm run <name>`, `pnpm run <name>`, `yarn run <name>`, `bun run <name>`
  const runRegex = /\b(?:npm|pnpm|yarn|bun)\s+run\s+([a-zA-Z0-9:._-]+)/g;
  let match;
  while ((match = runRegex.exec(text)) !== null) {
    const script = match[1];
    if (!script.startsWith('<') && !script.startsWith('-')) {
      refs.add(script);
    }
  }

  // Match `npm test`
  if (/\bnpm\s+test\b/.test(text)) {
    refs.add('test');
  }

  return [...refs];
}

export function lintInstructionFiles(root, scan) {
  const instructionFiles = discoverInstructionFiles(root, scan);
  const findings = [];

  if (!instructionFiles.length) {
    findings.push({
      ruleId: 'AR001',
      severity: 'warning',
      category: 'instructions',
      file: 'AGENTS.md',
      message: 'No agent instruction files detected (AGENTS.md, CLAUDE.md, .cursor/rules/*.mdc, or copilot-instructions.md).',
      remediation: 'Run `agentready init` to generate repository-scoped instructions.',
    });
    return { instructionFiles, findings };
  }

  for (const { path, content } of instructionFiles) {
    if (content.length > 12000) {
      findings.push({
        ruleId: 'AR002',
        severity: 'warning',
        category: 'instructions',
        file: path,
        message: `${path} is ${content.length} characters (> 12,000); long instruction files dilute agent attention.`,
        remediation: 'Keep top-level AGENTS.md concise and move deep references into topic docs.',
      });
    }
    if (!/test|check|verify|pytest|cargo test|go test|验证|测试/i.test(content)) {
      findings.push({
        ruleId: 'AR003',
        severity: 'warning',
        category: 'instructions',
        file: path,
        message: `${path} does not mention any verification or test commands.`,
        remediation: 'Document the exact test, lint, or typecheck command agents should run before completing a task.',
      });
    }
    if (!/do not|don't|avoid|never|forbidden|must not|不要|避免|禁止/i.test(content)) {
      findings.push({
        ruleId: 'AR004',
        severity: 'warning',
        category: 'instructions',
        file: path,
        message: `${path} does not state clear safety boundaries or forbidden edits.`,
        remediation: 'Specify generated files, secrets, or sensitive paths that agents should not modify casually.',
      });
    }
    if (/\b(?:TODO|TBD|FIXME)\b|待补充/.test(content)) {
      findings.push({
        ruleId: 'AR005',
        severity: 'warning',
        category: 'instructions',
        file: path,
        message: `${path} contains unfinished placeholders (TODO/TBD/FIXME).`,
        remediation: 'Replace placeholders with concrete repository rules and commands.',
      });
    }
  }

  // Cross-check referenced package.json scripts against actual scripts
  const packageJson = readJson(join(root, 'package.json'));
  if (packageJson && typeof packageJson.scripts === 'object') {
    const definedScripts = new Set(Object.keys(packageJson.scripts || {}));
    for (const { path, content } of instructionFiles) {
      const refs = extractReferencedScripts(content);
      for (const script of refs) {
        if (!definedScripts.has(script) && !BUILTIN_SCRIPT_NAMES.has(script)) {
          findings.push({
            ruleId: 'AR006',
            severity: 'warning',
            category: 'command_sync',
            file: path,
            message: `${path} references script \`${script}\`, which is not defined in package.json.`,
            remediation: `Update ${path} to match an existing script in package.json or add \`${script}\` to package.json.`,
          });
        }
      }
    }
  }

  return { instructionFiles, findings };
}

export function doctorRepository(root) {
  const scan = scanRepository(root);
  const { instructionFiles, findings: instructionFindings } = lintInstructionFiles(root, scan);
  const { configs: agentConfigs, findings: configFindings } = inspectAgentConfigs(root);
  const findings = [...instructionFindings, ...configFindings];

  // 1. Instructions (25 pts)
  let instructionsScore = 0;
  if (instructionFiles.length > 0) {
    instructionsScore += 10;
    const hasVerification = instructionFiles.some((f) => /test|check|verify|pytest|cargo test|go test|验证|测试/i.test(f.content));
    const hasBoundaries = instructionFiles.some((f) => /do not|don't|avoid|never|forbidden|must not|不要|避免|禁止/i.test(f.content));
    const hasQualityIssues = instructionFindings.some((f) => f.category === 'instructions' && ['AR002', 'AR005'].includes(f.ruleId));
    if (hasVerification) instructionsScore += 5;
    if (hasBoundaries) instructionsScore += 5;
    if (!hasQualityIssues) instructionsScore += 5;
  }

  // 2. Verification & CI (20 pts)
  let verificationScore = 0;
  const verificationCommands = scan.commands.filter((c) => c.name !== 'install');
  if (verificationCommands.length > 0) {
    verificationScore += 12;
  } else {
    findings.push({
      ruleId: 'AR020',
      severity: 'warning',
      category: 'verification',
      file: 'package.json',
      message: 'No automated verification command (test, lint, check, build) was detected.',
      remediation: 'Add a deterministic test or check script so agents can verify changes locally.',
    });
  }

  const ciWorkflows = scan.files
    .map((f) => f.path)
    .filter((p) => /^\.github\/workflows\/[^/]+\.(?:yml|yaml)$/i.test(p) || p === '.gitlab-ci.yml' || p === '.circleci/config.yml');

  if (ciWorkflows.length > 0) {
    verificationScore += 8;
  } else {
    findings.push({
      ruleId: 'AR021',
      severity: 'info',
      category: 'verification',
      file: '.github/workflows',
      message: 'No CI workflow configuration detected (.github/workflows/*.yml).',
      remediation: 'Add a GitHub Actions workflow to run tests on pull requests.',
    });
  }

  // 3. Codex & MCP Config (15 pts)
  let codexMcpScore = 0;
  const configErrors = configFindings.filter((f) => f.severity === 'error');
  const configWarnings = configFindings.filter((f) => f.severity === 'warning');
  if (agentConfigs.length > 0) {
    if (configErrors.length === 0) {
      codexMcpScore = configWarnings.length === 0 ? 15 : 11;
    } else {
      codexMcpScore = 0;
    }
  } else {
    codexMcpScore = 10;
    findings.push({
      ruleId: 'AR016',
      severity: 'info',
      category: 'codex_mcp',
      file: '.codex/config.toml',
      message: 'No project-level Codex (.codex/config.toml) or MCP (.mcp.json) config detected.',
      remediation: 'Optional: add `.codex/config.toml` or run `agentready mcp` to expose repo-local MCP tools.',
    });
  }

  // 4. Command Sync (15 pts)
  const driftFindings = instructionFindings.filter((f) => f.category === 'command_sync');
  let commandSyncScore = 0;
  if (instructionFiles.length === 0) {
    commandSyncScore = 5;
  } else if (driftFindings.length === 0) {
    commandSyncScore = 15;
  } else {
    commandSyncScore = Math.max(0, 15 - driftFindings.length * 5);
  }

  // 5. Repository Hygiene & Safety (15 pts)
  let hygieneScore = 0;
  const hasReadme = fileExists(root, 'README.md') || fileExists(root, 'readme.md');
  const hasLicense = fileExists(root, 'LICENSE') || fileExists(root, 'LICENSE.md');
  const gitignore = readText(join(root, '.gitignore'));

  if (hasReadme) {
    hygieneScore += 4;
  } else {
    findings.push({
      ruleId: 'AR030',
      severity: 'warning',
      category: 'hygiene',
      file: 'README.md',
      message: 'Missing README.md at repository root.',
      remediation: 'Add a README.md explaining purpose, setup, and usage.',
    });
  }

  if (hasLicense) {
    hygieneScore += 3;
  } else {
    findings.push({
      ruleId: 'AR031',
      severity: 'info',
      category: 'hygiene',
      file: 'LICENSE',
      message: 'Missing LICENSE file at repository root.',
      remediation: 'Add an explicit OSI-approved license (e.g., MIT or Apache-2.0).',
    });
  }

  if (gitignore.trim()) {
    hygieneScore += 4;
  } else {
    findings.push({
      ruleId: 'AR032',
      severity: 'warning',
      category: 'hygiene',
      file: '.gitignore',
      message: 'Missing .gitignore file.',
      remediation: 'Add a .gitignore to keep build outputs and local secrets out of commits.',
    });
  }

  const secretFiles = scan.files
    .map((f) => f.path)
    .filter((p) => {
      const base = p.split('/').pop() || '';
      if (/^\.env\.(?:example|sample|template|dist)$/i.test(base)) return false;
      return base === '.env' || /^\.env\.(?!example|sample|template|dist)/i.test(base) || /\.(?:pem|key|p12)$/i.test(base);
    });

  if (secretFiles.length === 0) {
    hygieneScore += 4;
  } else {
    for (const secretPath of secretFiles) {
      findings.push({
        ruleId: 'AR033',
        severity: 'error',
        category: 'hygiene',
        file: secretPath,
        message: `Sensitive file detected in workspace: ${secretPath}.`,
        remediation: 'Ensure sensitive files are excluded via .gitignore and never committed to git history.',
      });
    }
  }

  // 6. Governance & Context Docs (10 pts)
  let governanceScore = 0;
  if (fileExists(root, 'CONTRIBUTING.md')) {
    governanceScore += 4;
  } else {
    findings.push({
      ruleId: 'AR040',
      severity: 'info',
      category: 'governance',
      file: 'CONTRIBUTING.md',
      message: 'No CONTRIBUTING.md detected.',
      remediation: 'Add CONTRIBUTING.md with PR workflow, style rules, and testing expectations.',
    });
  }

  if (fileExists(root, 'SECURITY.md') || existsSync(join(root, '.github', 'SECURITY.md'))) {
    governanceScore += 3;
  } else {
    findings.push({
      ruleId: 'AR041',
      severity: 'info',
      category: 'governance',
      file: 'SECURITY.md',
      message: 'No SECURITY.md detected.',
      remediation: 'Add SECURITY.md describing how to report vulnerabilities responsibly.',
    });
  }

  if (fileExists(root, 'CHANGELOG.md') || fileExists(root, 'MEMORY.md') || fileExists(root, 'AI_CONTEXT.md')) {
    governanceScore += 3;
  }

  const categories = [
    { id: 'instructions', label: 'Agent Instructions', score: instructionsScore, max: 25 },
    { id: 'verification', label: 'Verification & CI', score: verificationScore, max: 20 },
    { id: 'codex_mcp', label: 'Codex & MCP Config', score: codexMcpScore, max: 15 },
    { id: 'command_sync', label: 'Instruction-Script Sync', score: commandSyncScore, max: 15 },
    { id: 'hygiene', label: 'Repo Hygiene & Safety', score: hygieneScore, max: 15 },
    { id: 'governance', label: 'Governance & Context', score: governanceScore, max: 10 },
  ];

  const score = categories.reduce((sum, cat) => sum + cat.score, 0);
  const maxScore = categories.reduce((sum, cat) => sum + cat.max, 0);
  const grade = scoreToGrade(score);

  const summary = {
    errors: findings.filter((f) => f.severity === 'error').length,
    warnings: findings.filter((f) => f.severity === 'warning').length,
    infos: findings.filter((f) => f.severity === 'info').length,
  };

  return {
    tool: 'agentready',
    generatedAt: nowIso(),
    repository: {
      name: scan.name,
      root: scan.root,
      languages: scan.languages.slice(0, 5),
      packageManagers: scan.packageManagers,
      instructionFiles: instructionFiles.map((f) => f.path),
      agentConfigs: agentConfigs.map((c) => ({ path: c.path, type: c.type, serverCount: c.servers.length })),
      ciWorkflows,
    },
    score,
    maxScore,
    grade,
    categories,
    summary,
    findings,
  };
}

export function scoreToGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

export function evaluateGate(report, options = {}) {
  const minScore = options.minScore !== undefined ? Number(options.minScore) : 60;
  const failOn = options.failOn || 'error';
  const reasons = [];

  if (!Number.isNaN(minScore) && report.score < minScore) {
    reasons.push(`Readiness score ${report.score}/${report.maxScore} is below minimum threshold ${minScore}.`);
  }

  if (failOn === 'error' && report.summary.errors > 0) {
    reasons.push(`Found ${report.summary.errors} error finding(s).`);
  } else if (failOn === 'warning' && (report.summary.errors > 0 || report.summary.warnings > 0)) {
    reasons.push(`Found ${report.summary.errors} error(s) and ${report.summary.warnings} warning(s).`);
  }

  return {
    passed: reasons.length === 0,
    minScore,
    failOn,
    reasons,
  };
}

export function formatDoctorText(report) {
  const lines = [
    `AgentReady Doctor — ${report.repository.name}`,
    `Score: ${report.score}/${report.maxScore} (Grade ${report.grade})`,
    `Findings: ${report.summary.errors} error(s), ${report.summary.warnings} warning(s), ${report.summary.infos} info(s)`,
    '',
    'Breakdown:',
  ];

  for (const cat of report.categories) {
    const bar = renderBar(cat.score, cat.max);
    lines.push(`  ${cat.label.padEnd(26)} ${String(cat.score).padStart(2)}/${String(cat.max).padEnd(2)}  ${bar}`);
  }

  if (report.findings.length > 0) {
    lines.push('', 'Findings:');
    for (const f of report.findings) {
      const loc = f.line ? `${f.file}:${f.line}` : f.file;
      lines.push(`  [${f.severity.toUpperCase()}] ${f.ruleId} (${loc}) ${f.message}`);
      if (f.remediation) {
        lines.push(`      -> ${f.remediation}`);
      }
    }
  } else {
    lines.push('', 'No findings. Repository is ready for AI coding agents.');
  }

  return lines.join('\n');
}

export function formatDoctorMarkdown(report) {
  const categoryRows = report.categories.map((cat) => [
    cat.label,
    `${cat.score} / ${cat.max}`,
    `${Math.round((cat.score / cat.max) * 100)}%`,
  ]);

  const findingRows = report.findings.map((f) => [
    `\`${f.ruleId}\``,
    f.severity.toUpperCase(),
    `\`${f.line ? `${f.file}:${f.line}` : f.file}\``,
    f.message.replace(/\|/g, '\\|'),
  ]);

  const findingsSection = findingRows.length
    ? table(['Rule', 'Severity', 'Location', 'Message'], findingRows)
    : '- No findings detected.';

  return `${heading(`AgentReady Readiness Report — ${report.repository.name}`, 1)}

Generated on ${report.generatedAt}.

- **Score**: **${report.score} / ${report.maxScore}** (Grade **${report.grade}**)
- **Findings**: ${report.summary.errors} error(s), ${report.summary.warnings} warning(s), ${report.summary.infos} info(s)
- **Instruction Files**: ${report.repository.instructionFiles.map((p) => `\`${p}\``).join(', ') || 'None'}
- **Agent Configs**: ${report.repository.agentConfigs.map((c) => `\`${c.path}\` (${c.serverCount} server(s))`).join(', ') || 'None'}

${heading('Category Breakdown')}

${table(['Category', 'Score', 'Coverage'], categoryRows)}

${heading('Findings')}

${findingsSection}
`;
}

export function formatDoctorSarif(report, version = PACKAGE_VERSION) {
  const levelMap = { error: 'error', warning: 'warning', info: 'note' };
  const ruleMap = new Map();

  for (const f of report.findings) {
    if (!ruleMap.has(f.ruleId)) {
      ruleMap.set(f.ruleId, {
        id: f.ruleId,
        name: f.ruleId,
        shortDescription: { text: f.category },
        help: { text: f.remediation || f.message },
        defaultConfiguration: { level: levelMap[f.severity] || 'note' },
      });
    }
  }

  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'AgentReady',
            version,
            informationUri: 'https://github.com/wang5333/Agent-ready',
            rules: [...ruleMap.values()],
          },
        },
        results: report.findings.map((f) => ({
          ruleId: f.ruleId,
          level: levelMap[f.severity] || 'note',
          message: { text: f.remediation ? `${f.message} Remediation: ${f.remediation}` : f.message },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.file },
                ...(f.line ? { region: { startLine: f.line } } : {}),
              },
            },
          ],
        })),
      },
    ],
  };
}

function renderBar(score, max) {
  const width = 10;
  const filled = Math.round((score / max) * width);
  return `[${'#'.repeat(filled)}${'-'.repeat(width - filled)}]`;
}
