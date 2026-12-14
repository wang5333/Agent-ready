import { join } from 'node:path';
import {
  doctorRepository,
  evaluateGate,
  formatDoctorMarkdown,
  formatDoctorSarif,
  formatDoctorText,
} from '../core/doctor.mjs';
import { writeText } from '../core/fs.mjs';
import { getOutputRoot } from './shared.mjs';

export async function commandDoctor(context) {
  const report = doctorRepository(context.cwd);
  const format = String(context.options.format || 'text').toLowerCase();

  let output;
  let defaultFile = 'READINESS_REPORT.md';

  if (format === 'json') {
    output = JSON.stringify(report, null, 2);
    defaultFile = 'agentready-report.json';
  } else if (format === 'sarif') {
    output = JSON.stringify(formatDoctorSarif(report, context.version), null, 2);
    defaultFile = 'agentready.sarif';
  } else if (format === 'markdown' || format === 'md') {
    output = formatDoctorMarkdown(report);
    defaultFile = 'READINESS_REPORT.md';
  } else if (format === 'text') {
    output = formatDoctorText(report);
    defaultFile = 'READINESS_REPORT.txt';
  } else {
    throw new Error(`Unsupported doctor format: ${format}. Expected text, json, markdown, or sarif.`);
  }

  const shouldWrite = context.options.write === true || context.options.write === 'true' || Boolean(context.outDir);
  if (shouldWrite) {
    const target = join(getOutputRoot(context), defaultFile);
    writeText(target, output);
    console.log(`wrote ${target}`);
  } else {
    console.log(output);
  }

  const enforceGate = Boolean(context.options.ci) || context.options['min-score'] !== undefined || context.options['fail-on'] !== undefined;
  if (enforceGate) {
    const gate = evaluateGate(report, {
      minScore: context.options['min-score'],
      failOn: context.options['fail-on'] || 'error',
    });
    if (!gate.passed) {
      for (const reason of gate.reasons) {
        console.error(`agentready doctor failed: ${reason}`);
      }
      process.exitCode = 1;
    }
  }
}
