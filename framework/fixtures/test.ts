import { randomUUID } from 'node:crypto';
import { test as base, expect } from '@playwright/test';
import type { GenerationScenario } from '../../app/server/generation.ts';
import type { DefectName } from '../../app/server/test-support.ts';
import { DeckwrightApi } from '../api/deckwright-api.ts';
import { DashboardPage } from '../pages/dashboard.page.ts';
import { EditorPage } from '../pages/editor.page.ts';

export interface Workspace {
  id: string;
  /** Address of this workspace's dashboard. */
  url: string;
  api: DeckwrightApi;
  /** Chooses the simulated generator's next replies, for this workspace only. */
  setGeneration(scenario: GenerationScenario): Promise<void>;
}

export interface TestOptions {
  /**
   * A product defect to switch on for the test's workspace. The normal suite never sets it.
   * The defect-detection suite uses it to run the same, unmodified tests against a broken product.
   */
  seededDefect: DefectName | undefined;
}

interface Fixtures {
  /**
   * An empty workspace that belongs to one test only. It is created before the test and deleted,
   * with everything in it, afterwards, including when the test fails.
   */
  workspace: Workspace;
  dashboard: DashboardPage;
  editor: EditorPage;
}

export const test = base.extend<TestOptions & Fixtures>({
  seededDefect: [undefined, { option: true }],

  workspace: async ({ request, seededDefect }, use) => {
    const id = `test-${randomUUID()}`;
    const settingsUrl = `/api/test-support/workspaces/${id}`;
    const configure = async (generation?: GenerationScenario) => {
      const response = await request.put(settingsUrl, {
        data: { defect: seededDefect, generation },
      });
      expect(response.status(), 'test workspace is configured').toBe(204);
    };

    await configure();
    await use({
      id,
      url: `/w/${id}`,
      api: new DeckwrightApi(request, id),
      setGeneration: configure,
    });
    const cleanup = await request.delete(settingsUrl);
    expect(cleanup.status(), 'test workspace is deleted').toBe(204);
  },

  dashboard: async ({ page, workspace }, use) => {
    await use(new DashboardPage(page, workspace.url));
  },

  editor: async ({ page, workspace }, use) => {
    await use(new EditorPage(page, workspace.url));
  },
});

export { expect };
