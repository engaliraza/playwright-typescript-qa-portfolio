import type { DefectName } from '../app/server/test-support.ts';

export interface DetectionScenario {
  /** What a user would experience. */
  risk: string;
  /** The product defect that is switched on. */
  defect: DefectName;
  /** The test that has to notice it: its file, and enough of its title to select it. */
  file: string;
  title: string;
  /**
   * Text that must appear in the failure: the check that failed and the value it received. A test
   * that fails somewhere else, or because the page was slow, therefore does not count as detection.
   */
  symptoms: string[];
}

const FLAGSHIP = {
  file: 'tests/e2e/presentation-persistence.spec.ts',
  title: 'an edited presentation keeps',
};

/** Every test listed here belongs to the normal suite and runs unmodified. */
export const SCENARIOS: readonly DetectionScenario[] = [
  {
    risk: 'Save reports success but nothing is stored',
    defect: 'save-not-persisted',
    ...FLAGSHIP,
    symptoms: ['all slides are there, once each and in order', '+ Array []'],
  },
  {
    risk: 'A later edit is saved, but the previous version comes back',
    defect: 'stale-read',
    ...FLAGSHIP,
    symptoms: ['saved content', '- Decision needed', '+ Setup time fell'],
  },
  {
    risk: 'Formatting disappears after reopening',
    defect: 'formatting-dropped',
    ...FLAGSHIP,
    symptoms: [
      'saved layout',
      'Received: "title-content"',
      'saved alignment',
      'Received: "left"',
      'saved theme',
      'Received: "harbor"',
    ],
  },
  {
    risk: 'Text can no longer be edited after reopening',
    defect: 'text-locked-on-reopen',
    ...FLAGSHIP,
    symptoms: ['reopened content is editable', 'Received: readOnly'],
  },
  {
    risk: 'Saving creates a duplicate slide',
    defect: 'duplicate-slide-on-save',
    ...FLAGSHIP,
    symptoms: [
      'all slides are there, once each and in order',
      '+   "Slide 4: Pilot results: 14 sites live"',
    ],
  },
  {
    risk: 'A failed save is reported as successful',
    defect: 'save-errors-swallowed',
    file: 'tests/e2e/save-failures.spec.ts',
    title: 'a server error is reported',
    symptoms: ['Expected: "Not saved"', 'Received: "All changes saved"'],
  },
  {
    risk: 'Work saved while offline is silently lost',
    defect: 'save-errors-swallowed',
    file: 'tests/e2e/save-failures.spec.ts',
    title: 'losing the connection keeps the edit',
    symptoms: ['Expected: "Not saved"', 'Received: "All changes saved"'],
  },
  {
    risk: 'Invalid data opens as an empty presentation',
    defect: 'invalid-data-accepted',
    file: 'tests/e2e/invalid-data.spec.ts',
    title: 'unreadable presentation data',
    symptoms: [
      'Expected: "This presentation could not be opened"',
      'Received: "Presentation editor"',
    ],
  },
  {
    risk: 'Text typed while a save is running is lost',
    defect: 'typing-during-save-lost',
    file: 'tests/e2e/slow-responses.spec.ts',
    title: 'text typed while a save is running',
    symptoms: ['Expected: "Unsaved changes"', 'Received: "All changes saved"'],
  },
  {
    risk: 'Failed generation is reported as successful',
    defect: 'generation-false-success',
    file: 'tests/e2e/generation.spec.ts',
    title: '\\(malformed\\)',
    symptoms: ['could not be read', 'element(s) not found'],
  },
  {
    risk: 'Unsaved changes are discarded without asking',
    defect: 'unsaved-guard-disabled',
    file: 'tests/e2e/unsaved-changes.spec.ts',
    title: '"Keep editing" leaves',
    symptoms: ['You have unsaved changes', 'element(s) not found'],
  },
];
