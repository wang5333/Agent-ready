import { join } from 'node:path';
import { readText, writeText } from '../core/fs.mjs';
import { scanRepository } from '../core/scanner.mjs';

export function getOutputRoot(context) {
  return context.outDir || context.cwd;
}

export function getScan(context) {
  return scanRepository(context.cwd);
}

export function emitFile(context, relativePath, content) {
  if (context.write) {
    const target = join(getOutputRoot(context), relativePath);
    writeText(target, content);
    console.log(`wrote ${target}`);
  } else {
    console.log(content);
  }
}

export function readInput(context) {
  if (context.options.input) {
    return readText(context.options.input);
  }
  return context.args.join(' ');
}

export function languageLabel(context) {
  if (context.lang === 'zh') return '中文';
  if (context.lang === 'en') return 'English';
  return 'Bilingual / 双语';
}
