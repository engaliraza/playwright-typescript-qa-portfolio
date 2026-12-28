import type { Slide } from '../../app/shared/contracts.ts';

/** Builds a valid slide. Pass only the fields that matter to the test. */
export function buildSlide(overrides: Partial<Slide> = {}): Slide {
  return {
    id: crypto.randomUUID(),
    layout: 'title-content',
    align: 'left',
    title: 'Slide title',
    body: 'Slide content',
    ...overrides,
  };
}

export const slidesTitled = (...titles: string[]): Slide[] =>
  titles.map((title) => buildSlide({ title, body: `Content for ${title}` }));
