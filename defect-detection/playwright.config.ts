import { defineConfig, devices, type Project } from '@playwright/test';
import type { TestOptions } from '../framework/fixtures/test.ts';
import mainConfig from '../playwright.config.ts';
import { SCENARIOS } from './scenarios.ts';

/**
 * Runs selected tests against the healthy product (the control) and with one defect switched on.
 *
 * Tests are expected to fail here, so this configuration is separate from the main one and its
 * results are judged by run.ts. Run it with `npm run test:defects`.
 */
const root = `${import.meta.dirname}/..`;
const weakVsRobust = { testDir: import.meta.dirname, testMatch: 'weak-vs-robust.spec.ts' };

const control: Project<TestOptions> = {
  name: 'control',
  testMatch: [...new Set(SCENARIOS.map(({ file }) => file))],
  grep: SCENARIOS.map(({ title }) => new RegExp(title)),
};

const defectProjects: Project<TestOptions>[] = SCENARIOS.map(({ defect, file, title }, index) => ({
  name: `defect-${index + 1}`,
  testMatch: file,
  grep: new RegExp(title),
  use: { seededDefect: defect },
}));

export default defineConfig<TestOptions>({
  ...mainConfig,
  testDir: root,
  outputDir: `${root}/defect-results/artifacts`,
  reporter: [
    ['json', { outputFile: `${root}/defect-results/results.json` }],
    ['html', { outputFolder: `${root}/defect-results/report`, open: 'never' }],
  ],
  retries: 0,
  // Failing is the expected outcome, so keep the wait for each expected failure short.
  expect: { timeout: 3_000 },
  use: { ...mainConfig.use, ...devices['Desktop Chrome'] },
  projects: [
    { name: 'healthy', ...weakVsRobust },
    { name: 'broken-save', ...weakVsRobust, use: { seededDefect: 'save-not-persisted' } },
    control,
    ...defectProjects,
  ],
  webServer: {
    ...(mainConfig.webServer as object),
    command: 'node app/server/main.ts',
    cwd: root,
  },
});
