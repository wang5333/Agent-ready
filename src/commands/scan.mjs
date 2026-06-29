import { getScan } from './shared.mjs';

export async function commandScan(context) {
  const scan = getScan(context);
  const compact = {
    name: scan.name,
    description: scan.description,
    languages: scan.languages,
    frameworks: scan.frameworks,
    packageManagers: scan.packageManagers,
    commands: scan.commands,
    docs: scan.docs,
    importantFiles: scan.importantFiles,
    riskyPaths: scan.riskyPaths,
    generatedPaths: scan.generatedPaths,
    git: scan.git,
  };
  console.log(JSON.stringify(compact, null, 2));
}
