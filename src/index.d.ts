export type FindingSeverity = 'error' | 'warning' | 'info';

export type FindingCategory =
  | 'instructions'
  | 'command_sync'
  | 'codex_mcp'
  | 'verification'
  | 'hygiene'
  | 'governance';

export type ReadinessGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface SecretHit {
  type: string;
  line: number;
}

export interface CodexMcpServer {
  name: string;
  line: number;
  command: string | null;
  url: string | null;
  args: string | null;
  enabled: boolean;
  envKeys: string[];
}

export interface TomlSyntaxError {
  line: number;
  message: string;
}

export interface ParsedCodexToml {
  servers: CodexMcpServer[];
  syntaxErrors: TomlSyntaxError[];
}

export interface McpJsonServer {
  name: string;
  command: string | null;
  url: string | null;
}

export interface AgentConfigSummary {
  path: string;
  type: 'codex-toml' | 'mcp-json';
  servers: Array<CodexMcpServer | McpJsonServer>;
}

export interface DoctorFinding {
  ruleId: string;
  severity: FindingSeverity;
  category: FindingCategory;
  file: string;
  line?: number;
  message: string;
  remediation?: string;
}

export interface InspectAgentConfigsResult {
  configs: AgentConfigSummary[];
  findings: DoctorFinding[];
}

export interface InstructionFile {
  path: string;
  content: string;
}

export interface LintInstructionFilesResult {
  instructionFiles: InstructionFile[];
  findings: DoctorFinding[];
}

export interface ScannedFile {
  path: string;
  fullPath: string;
  size: number;
}

export interface LanguageStat {
  name: string;
  count: number;
}

export interface DetectedCommand {
  name: string;
  command: string;
  source: string;
}

export interface GitInfo {
  isGitRepo: boolean;
  branch: string | null;
  remoteUrl: string | null;
  status: string[];
  recentCommits: string[];
}

export interface ScanReport {
  root: string;
  name: string;
  description: string;
  languages: LanguageStat[];
  frameworks: string[];
  packageManagers: string[];
  commands: DetectedCommand[];
  scripts: Record<string, string>;
  docs: string[];
  importantFiles: string[];
  riskyPaths: string[];
  generatedPaths: string[];
  files: ScannedFile[];
  git: GitInfo;
}

export interface DoctorCategoryScore {
  id: FindingCategory;
  label: string;
  score: number;
  max: number;
}

export interface DoctorSummary {
  errors: number;
  warnings: number;
  infos: number;
}

export interface DoctorReport {
  tool: 'agentready';
  generatedAt: string;
  repository: {
    name: string;
    root: string;
    languages: LanguageStat[];
    packageManagers: string[];
    instructionFiles: string[];
    agentConfigs: Array<{
      path: string;
      type: 'codex-toml' | 'mcp-json';
      serverCount: number;
    }>;
    ciWorkflows: string[];
  };
  score: number;
  maxScore: number;
  grade: ReadinessGrade;
  categories: DoctorCategoryScore[];
  summary: DoctorSummary;
  findings: DoctorFinding[];
}

export interface EvaluateGateOptions {
  minScore?: number;
  failOn?: 'error' | 'warning' | 'none';
}

export interface EvaluateGateResult {
  passed: boolean;
  minScore: number;
  failOn: string;
  reasons: string[];
}

export interface SarifReport {
  $schema: string;
  version: '2.1.0';
  runs: Array<{
    tool: {
      driver: {
        name: string;
        version: string;
        informationUri: string;
        rules: Array<{
          id: string;
          name: string;
          shortDescription: { text: string };
          help: { text: string };
          defaultConfiguration: { level: 'error' | 'warning' | 'note' };
        }>;
      };
    };
    results: Array<{
      ruleId: string;
      level: 'error' | 'warning' | 'note';
      message: { text: string };
      locations: Array<{
        physicalLocation: {
          artifactLocation: { uri: string };
          region?: { startLine: number };
        };
      }>;
    }>;
  }>;
}

export function detectSecrets(content: string): SecretHit[];
export function parseCodexToml(content: string): ParsedCodexToml;
export function inspectAgentConfigs(root: string): InspectAgentConfigsResult;
export function discoverInstructionFiles(root: string, scan: ScanReport): InstructionFile[];
export function extractReferencedScripts(content: string): string[];
export function lintInstructionFiles(root: string, scan: ScanReport): LintInstructionFilesResult;
export function doctorRepository(root: string): DoctorReport;
export function scoreToGrade(score: number): ReadinessGrade;
export function evaluateGate(report: DoctorReport, options?: EvaluateGateOptions): EvaluateGateResult;
export function formatDoctorText(report: DoctorReport): string;
export function formatDoctorMarkdown(report: DoctorReport): string;
export function formatDoctorSarif(report: DoctorReport, version?: string): SarifReport;
export function scanRepository(root: string): ScanReport;
