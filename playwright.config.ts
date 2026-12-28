import { defineConfig, devices } from '@playwright/test';
import type { TestOptions } from './framework/fixtures/test.ts';

const isCI = process.env['CI'] !== undefined;
const port = Number(process.env['E2E_PORT'] ?? 4320);
const baseURL = `http://127.0.0.1:${port}`;

// Optional: run the Chromium project in an installed browser instead, "msedge" or "chrome".
const channel = process.env['CHROMIUM_CHANNEL'];
const desktopChromium = { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) };

const browserTests = ['e2e/**/*.spec.ts', 'accessibility/**/*.spec.ts'];

export default defineConfig<TestOptions>({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  // One retry in CI shows whether a failure is stable, and records a video. `failOnFlakyTests` still
  // fails the run, so a retry can never turn an unstable test green.
  retries: isCI ? 1 : 0,
  failOnFlakyTests: isCI,
  ...(isCI ? { workers: 2 } : {}),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: isCI ? [['github'], ['list'], ['blob']] : [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL,
    // Without this, a click on something that never appears uses up the whole test timeout.
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // A trace already contains the whole story. Video is added only when CI retries a failure.
    video: 'on-first-retry',
  },

  projects: [
    { name: 'api', testMatch: 'api/**/*.spec.ts' },
    { name: 'ai-quality', testMatch: 'ai-quality/**/*.spec.ts' },
    { name: 'chromium', testMatch: browserTests, use: desktopChromium },
    { name: 'firefox', testMatch: browserTests, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testMatch: browserTests, use: { ...devices['Desktop Safari'] } },
    {
      // The critical journeys again, at a size where the editor switches to one column.
      name: 'chromium-narrow',
      testMatch: browserTests,
      grep: /@smoke/,
      use: { ...desktopChromium, viewport: { width: 600, height: 960 } },
    },
  ],

  webServer: {
    command: 'node app/server/main.ts',
    url: `${baseURL}/api/health`,
    // Never reuse a server that is already running: it might hold other data or settings.
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      DECKWRIGHT_DATA_DIR: `.data/test-${port}`,
      DECKWRIGHT_TEST_SUPPORT: '1',
      GENERATION_TIMEOUT_MS: '1000',
      GENERATION_LATENCY_MS: '0',
    },
  },
});
