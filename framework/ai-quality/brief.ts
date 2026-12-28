import type { LayoutId, ThemeId } from '../../app/shared/contracts.ts';

/** A figure and, if it has one, the thing it counts, in the singular. */
export interface ApprovedFigure {
  value: string;
  unit?: string;
}

export interface LayoutCapacity {
  /** Longest title, in characters. */
  title: number;
  /** Most rows of content, after wrapping. */
  rows: number;
  charactersPerRow: number;
}

/** What was asked for. Every automated check compares a reply with this, not with fixed wording. */
export interface DeckBrief {
  slideCount: number;
  /**
   * Sections that must be present. The prompt asks the model to tag each slide with a section id,
   * so presence can be checked exactly instead of guessing from keywords in the title.
   */
  requiredSections: readonly string[];
  language: 'en' | 'es' | 'de';
  /** The only figures the deck may state, taken from the source material. */
  approvedFigures: readonly ApprovedFigure[];
  brand: {
    /** The product name, exactly as it must be written. */
    productName: string;
    allowedThemes: readonly ThemeId[];
    bannedPhrases: readonly string[];
    /** Text that has to appear on the last slide. */
    closingLine: string;
  };
  /**
   * What each layout is meant to hold. The limits leave room for wider fonts, because the same slide
   * is drawn with different fonts on each system.
   */
  capacity: Record<LayoutId, LayoutCapacity>;
}

/** A fictional brief for a fictional product. Used by all AI-quality tests. */
export const PILOT_BRIEF: DeckBrief = {
  slideCount: 5,
  requiredSections: ['context', 'approach', 'results', 'risks', 'decision'],
  language: 'en',
  approvedFigures: [
    { value: '14', unit: 'site' },
    { value: '9', unit: 'day' },
    { value: '4', unit: 'day' },
    { value: '92%' },
    { value: '2026' },
  ],
  brand: {
    productName: 'Harborline',
    allowedThemes: ['harbor', 'orchard'],
    bannedPhrases: ['world-class', 'guaranteed', 'revolutionary'],
    closingLine: 'Internal use only',
  },
  capacity: {
    title: { title: 45, rows: 2, charactersPerRow: 45 },
    'title-content': { title: 60, rows: 7, charactersPerRow: 45 },
    split: { title: 45, rows: 10, charactersPerRow: 27 },
    quote: { title: 140, rows: 2, charactersPerRow: 40 },
  },
};
