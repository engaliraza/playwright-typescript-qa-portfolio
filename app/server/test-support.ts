import { randomUUID } from 'node:crypto';
import type { Presentation, UpdatePresentationRequest } from '../shared/contracts.ts';
import type { GenerationScenario } from './generation.ts';
import type { PresentationStore } from './store.ts';
import { asObject } from './validation.ts';
import { invalid } from './errors.ts';

/**
 * Test support: seeded defects and simulated generation outcomes.
 *
 * Active only when DECKWRIGHT_TEST_SUPPORT=1. Settings apply to one workspace, so a
 * test that seeds a defect cannot affect a test running beside it.
 */

/** Product defects that the automated tests are expected to detect. */
export const DEFECTS = [
  // Implemented in the store wrapper below.
  'save-not-persisted',
  'stale-read',
  'formatting-dropped',
  'duplicate-slide-on-save',
  // Implemented in the generation route.
  'generation-false-success',
  // Implemented in the browser client (app/client/defects.js).
  'text-locked-on-reopen',
  'unsaved-guard-disabled',
  'save-errors-swallowed',
  'invalid-data-accepted',
  'typing-during-save-lost',
] as const;

export type DefectName = (typeof DEFECTS)[number];

const SCENARIOS: readonly GenerationScenario[] = [
  'variation-1',
  'variation-2',
  'variation-3',
  'timeout',
  'malformed',
  'partial',
];

export interface TestSettings {
  defect?: DefectName | undefined;
  generation?: GenerationScenario | undefined;
}

export class TestSettingsRegistry {
  readonly #settings = new Map<string, TestSettings>();

  get(workspace: string): TestSettings {
    return this.#settings.get(workspace) ?? {};
  }

  set(workspace: string, settings: TestSettings): void {
    this.#settings.set(workspace, settings);
  }

  delete(workspace: string): void {
    this.#settings.delete(workspace);
  }
}

export function parseTestSettings(value: unknown): TestSettings {
  const body = asObject(value, 'Test settings');
  const defect = DEFECTS.find((name) => name === body['defect']);
  const generation = SCENARIOS.find((name) => name === body['generation']);
  if (body['defect'] !== undefined && !defect) throw invalid('Unknown defect.');
  if (body['generation'] !== undefined && !generation)
    throw invalid('Unknown generation scenario.');
  return { defect, generation };
}

/** Wraps the real store and misbehaves in one specific way for workspaces with a seeded defect. */
export function withSeededDefects(
  store: PresentationStore,
  settings: TestSettingsRegistry,
): PresentationStore {
  const previousVersions = new Map<string, Presentation>();

  async function update(
    workspace: string,
    id: string,
    input: UpdatePresentationRequest,
  ): Promise<Presentation> {
    switch (settings.get(workspace).defect) {
      case 'save-not-persisted': {
        // Reports a convincing success, including a new revision, without writing anything.
        const current = await store.get(workspace, id);
        return { ...current, ...input, revision: input.revision + 1 };
      }
      case 'stale-read': {
        // Starts with the second save, as a cache that is filled once and never refreshed would.
        const current = await store.get(workspace, id);
        if (current.revision > 1) previousVersions.set(id, current);
        return store.update(workspace, id, input);
      }
      case 'formatting-dropped': {
        // The response looks right. Only the stored copy has lost its formatting.
        const saved = await store.update(workspace, id, {
          ...input,
          theme: 'harbor',
          slides: input.slides.map((slide) => ({
            ...slide,
            layout: 'title-content',
            align: 'left',
          })),
        });
        return { ...saved, theme: input.theme, slides: input.slides };
      }
      case 'duplicate-slide-on-save': {
        const last = input.slides.at(-1);
        const slides = last ? [...input.slides, { ...last, id: randomUUID() }] : input.slides;
        const saved = await store.update(workspace, id, { ...input, slides });
        return { ...saved, slides: input.slides };
      }
      default:
        return store.update(workspace, id, input);
    }
  }

  return {
    list: (workspace) => store.list(workspace),
    get: async (workspace, id) => {
      const current = await store.get(workspace, id);
      const isStale = settings.get(workspace).defect === 'stale-read';
      return (isStale && previousVersions.get(id)) || current;
    },
    create: (workspace, input) => store.create(workspace, input),
    update,
    remove: (workspace, id) => store.remove(workspace, id),
    removeWorkspace: (workspace) => store.removeWorkspace(workspace),
  };
}
