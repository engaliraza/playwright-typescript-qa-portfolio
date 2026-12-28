/**
 * Runs the defect-detection suite and judges it.
 *
 * Exit code 0 means: every test passes against the healthy product, and with a defect switched on
 * the weak test still passes while every other test fails with the expected symptom. Anything else is
 * reported and exits with 1. That includes a seeded defect that goes unnoticed, a test that fails for
 * another reason, and a test that is broken anyway and would "detect" everything.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import type { JSONReport, JSONReportSuite } from '@playwright/test/reporter';
import { SCENARIOS } from './scenarios.ts';

const root = path.resolve(import.meta.dirname, '..');
const resultsFile = path.join(root, 'defect-results', 'results.json');

interface Outcome {
  project: string;
  title: string;
  passed: boolean;
  failure: string;
}

function outcomesOf(suite: JSONReportSuite): Outcome[] {
  const own = suite.specs.flatMap((spec) =>
    spec.tests.map((test) => {
      const result = test.results.at(-1);
      return {
        project: test.projectName,
        title: spec.title,
        passed: result?.status === 'passed',
        failure: stripVTControlCharacters(
          result?.errors.map((error) => error.message ?? '').join('\n') ?? '',
        ),
      };
    }),
  );
  return [...own, ...(suite.suites ?? []).flatMap(outcomesOf)];
}

const firstLines = (text: string, count: number) =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .slice(0, count)
    .map((line) => `      ${line}`)
    .join('\n');

// A result file from an earlier run must never be mistaken for this one.
rmSync(resultsFile, { force: true });
const cli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const run = spawnSync(
  process.execPath,
  [cli, 'test', '--config=defect-detection/playwright.config.ts', ...process.argv.slice(2)],
  { cwd: root, encoding: 'utf8' },
);

let report: JSONReport;
try {
  report = JSON.parse(readFileSync(resultsFile, 'utf8')) as JSONReport;
} catch {
  console.error('The defect-detection suite did not produce results.\n', run.stdout, run.stderr);
  process.exit(1);
}

const outcomes = report.suites.flatMap(outcomesOf);
const problems: string[] = report.errors.map((error) => error.message ?? 'Unknown runner error');

function find(project: string, title: string): Outcome {
  const matches = outcomes.filter(
    (outcome) => outcome.project === project && new RegExp(title).test(outcome.title),
  );
  const [match] = matches;
  if (match && matches.length === 1) return match;
  problems.push(`Expected one result for ${project} ${title}, found ${matches.length}.`);
  return { project, title, passed: false, failure: 'no result' };
}

console.log('\nPART 1  One requirement, two tests: "an edited slide title is saved"\n');
const comparison = [
  { label: 'healthy product', project: 'healthy', robustShouldPass: true },
  { label: 'save stores nothing', project: 'broken-save', robustShouldPass: false },
];
for (const { label, project, robustShouldPass } of comparison) {
  const weak = find(project, 'WEAK');
  const robust = find(project, 'ROBUST');
  console.log(
    `  ${label.padEnd(22)} weak test: ${weak.passed ? 'passes' : 'FAILS'}   ` +
      `robust test: ${robust.passed ? 'passes' : 'FAILS'}`,
  );
  if (!weak.passed) problems.push(`The weak test should pass with: ${label}.`);
  if (robust.passed !== robustShouldPass) {
    problems.push(`The robust test gave the wrong answer with: ${label}.`);
  }
  if (!robustShouldPass) {
    const { failure } = robust;
    if (!failure.includes('exists after reopening') || !failure.includes('Received: 0')) {
      problems.push('The robust test failed for an unexpected reason.');
    }
    console.log(`\n    What the robust test reported:\n${firstLines(robust.failure, 6)}`);
  }
}

console.log('\nPART 2  Tests from the normal suite, run unmodified against a broken product\n');
SCENARIOS.forEach(({ risk, defect, file, title, symptoms }, index) => {
  const control = find('control', title);
  const { passed, failure } = find(`defect-${index + 1}`, title);
  const missing = symptoms.filter((symptom) => !failure.includes(symptom));
  const detected = control.passed && !passed && missing.length === 0;
  console.log(`  ${detected ? 'detected     ' : 'NOT CONFIRMED'}  ${risk}`);
  console.log(`                 ${defect} -> ${path.basename(file)}`);
  if (detected) return;
  if (!control.passed) {
    problems.push(`${file} also fails without a defect:\n${firstLines(control.failure, 8)}`);
  } else if (passed) {
    problems.push(`${defect}: ${file} passed although the product was broken.`);
  } else {
    problems.push(
      `${defect}: ${file} failed without "${missing.join('", "')}":\n${firstLines(failure, 30)}`,
    );
  }
});

if (problems.length > 0) {
  console.error(`\nNOT CONFIRMED\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `\nCONFIRMED  The weak test missed the defect, the robust test caught it, and ` +
    `all ${SCENARIOS.length} defect scenarios were detected with the expected symptom.`,
);
console.log('Failure details: npx playwright show-report defect-results/report');
