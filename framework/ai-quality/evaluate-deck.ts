import type { SlideContent, ThemeId } from '../../app/shared/contracts.ts';
import type { DeckBrief } from './brief.ts';

/**
 * Checks an AI-generated deck against its brief.
 *
 * The checks come in three layers, because they deserve different levels of trust:
 *
 * - `structure`: is this a complete, well-formed deck? Exact. A failure is always a defect.
 * - `business-rule`: does it respect the brief? Repeatable and strict, so it can reject a deck that a
 *   person would accept. It is only as good as the brief.
 * - `heuristic`: does something look wrong? An estimate that can be mistaken in both directions,
 *   so it asks for a person's attention and does not reject the deck.
 *
 * There is deliberately no "approved" verdict. These checks can show that a deck is unacceptable.
 * They cannot show that it is persuasive, well argued or true, and that is left to a reviewer.
 */
export type Layer = 'structure' | 'business-rule' | 'heuristic';

export interface Finding {
  rule: string;
  layer: Layer;
  /** 1-based slide number, when the finding concerns one slide. */
  slide?: number;
  detail: string;
}

export interface Evaluation {
  verdict: 'rejected' | 'needs-human-review';
  findings: Finding[];
}

export interface ModelReply {
  /** `stop` when the model finished by itself, `length` when its output was cut off. */
  finishReason: 'stop' | 'length';
  text: string;
}

interface GeneratedSlide extends SlideContent {
  section: string;
}

interface GeneratedDeck {
  theme: ThemeId;
  slides: GeneratedSlide[];
}

const LAYOUTS = ['title', 'title-content', 'split', 'quote'];
const ALIGNMENTS = ['left', 'center', 'right'];

export function evaluateDeck(reply: ModelReply, brief: DeckBrief): Evaluation {
  if (reply.finishReason === 'length') {
    return conclude([
      { rule: 'reply-truncated', layer: 'structure', detail: 'The reply was cut off.' },
    ]);
  }

  const parsed = parseDeck(reply.text);
  // Content checks on a malformed deck would only add noise, so stop at the first broken layer.
  if ('findings' in parsed) return conclude(parsed.findings);

  const { deck } = parsed;
  return conclude([
    ...checkStructure(deck, brief),
    ...checkBrand(deck, brief),
    ...checkFigures(deck, brief),
    ...checkCapacity(deck, brief),
    ...checkMarkup(deck),
    ...checkRepetition(deck),
    ...checkLanguage(deck, brief),
  ]);
}

function conclude(findings: Finding[]): Evaluation {
  const rejected = findings.some(({ layer }) => layer !== 'heuristic');
  return { verdict: rejected ? 'rejected' : 'needs-human-review', findings };
}

// ---- Structure ----

function parseDeck(text: string): { deck: GeneratedDeck } | { findings: Finding[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {
      findings: [{ rule: 'not-json', layer: 'structure', detail: 'The reply is not valid JSON.' }],
    };
  }
  const deck = value as Partial<GeneratedDeck> | null;
  if (typeof deck?.theme !== 'string' || !Array.isArray(deck.slides)) {
    const detail = 'The reply needs a theme and a list of slides.';
    return { findings: [{ rule: 'wrong-shape', layer: 'structure', detail }] };
  }
  const findings = deck.slides.flatMap(
    (slide: Partial<GeneratedSlide> | null, index): Finding[] => {
      const isValid =
        typeof slide?.title === 'string' &&
        typeof slide.body === 'string' &&
        typeof slide.section === 'string' &&
        LAYOUTS.includes(slide.layout ?? '') &&
        ALIGNMENTS.includes(slide.align ?? '');
      const detail = 'A field is missing, or a layout or alignment is unknown.';
      return isValid ? [] : [{ rule: 'wrong-shape', layer: 'structure', slide: index + 1, detail }];
    },
  );
  return findings.length > 0 ? { findings } : { deck: deck as GeneratedDeck };
}

function checkStructure({ slides }: GeneratedDeck, brief: DeckBrief): Finding[] {
  const findings: Finding[] = [];
  if (slides.length !== brief.slideCount) {
    findings.push({
      rule: 'slide-count',
      layer: 'structure',
      detail: `Asked for ${brief.slideCount} slides and received ${slides.length}.`,
    });
  }
  slides.forEach(({ title, body }, index) => {
    const slide = index + 1;
    if (title.trim() === '') {
      findings.push({ rule: 'missing-title', layer: 'structure', slide, detail: 'No title.' });
    }
    if (body.trim() === '') {
      findings.push({ rule: 'empty-content', layer: 'structure', slide, detail: 'No content.' });
    }
  });
  const present = new Set(slides.map(({ section }) => section));
  for (const section of brief.requiredSections.filter((name) => !present.has(name))) {
    findings.push({
      rule: 'missing-section',
      layer: 'structure',
      detail: `The required section "${section}" is missing.`,
    });
  }
  return findings;
}

// ---- Business rules ----

const textOf = ({ title, body }: SlideContent) => `${title}\n${body}`;

/** Finds the product name in the wrong capitalisation. A real misspelling goes unnoticed. */
function checkBrand({ theme, slides }: GeneratedDeck, { brand }: DeckBrief): Finding[] {
  const findings: Finding[] = [];
  const add = (detail: string, slide?: number) =>
    findings.push({
      rule: 'brand',
      layer: 'business-rule',
      detail,
      ...(slide === undefined ? {} : { slide }),
    });

  const literalName = brand.productName.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  const namePattern = new RegExp(literalName, 'gi');
  if (!brand.allowedThemes.includes(theme)) add(`The theme "${theme}" is not a brand theme.`);
  slides.forEach((slide, index) => {
    const text = textOf(slide);
    for (const [written] of text.matchAll(namePattern)) {
      if (written !== brand.productName) {
        add(`The product name is written "${written}".`, index + 1);
      }
    }
    for (const phrase of brand.bannedPhrases) {
      if (text.toLowerCase().includes(phrase.toLowerCase()))
        add(`Uses the banned phrase "${phrase}".`, index + 1);
    }
  });
  if (!slides.at(-1)?.body.includes(brand.closingLine)) {
    add(`The last slide must contain "${brand.closingLine}".`);
  }
  return findings;
}

/**
 * Compares every number in the deck with the source material.
 *
 * An unknown percentage, or an unknown amount of something the source counts ("12 sites"), rejects
 * the deck. Any other unknown number may be harmless ("3 things we learned", "Phase 2"), and so may a
 * known number with a different unit. Both are only pointed out to the reviewer.
 *
 * Claims without digits, and approved figures attached to the wrong fact, are not noticed.
 */
function checkFigures({ slides }: GeneratedDeck, { approvedFigures }: DeckBrief): Finding[] {
  const units = new Set(approvedFigures.flatMap(({ unit }) => unit ?? []));
  const pattern = /(\d+(?:[.,]\d+)*)(\s?%|\s?percent\b)?(?:[\s-]+(\p{L}+))?/giu;
  const findings: Finding[] = [];
  slides.forEach((slide, index) => {
    for (const [, digits = '', percent, nextWord = ''] of textOf(slide).matchAll(pattern)) {
      const value = percent ? `${digits}%` : digits;
      const word = nextWord.toLowerCase().replace(/s$/, '');
      const unit = units.has(word) ? word : undefined;
      const known = approvedFigures.filter((figure) => figure.value === value);
      if (known.length > 0 && (!unit || known.some((figure) => figure.unit === unit))) continue;

      const isUnsupported = known.length === 0 && (percent !== undefined || unit !== undefined);
      findings.push({
        rule: isUnsupported ? 'unsupported-figure' : 'unknown-number',
        layer: isUnsupported ? 'business-rule' : 'heuristic',
        slide: index + 1,
        detail: `"${unit ? `${value} ${nextWord}` : value}" is not in the source material.`,
      });
    }
  });
  return findings;
}

/** Estimates how many rows a text needs: every line break starts a new one, and long lines wrap. */
const rowsNeeded = (text: string, charactersPerRow: number) =>
  text
    .split('\n')
    .reduce((rows, line) => rows + Math.max(1, Math.ceil(line.length / charactersPerRow)), 0);

/** A fast estimate. Whether text really fits is measured in a browser, see tests/e2e. */
function checkCapacity({ slides }: GeneratedDeck, { capacity }: DeckBrief): Finding[] {
  return slides.flatMap(({ layout, title, body }, index) => {
    const limit = capacity[layout];
    const rows = rowsNeeded(body.trimEnd(), limit.charactersPerRow);
    const over = [
      title.length > limit.title ? `title ${title.length}/${limit.title} characters` : '',
      rows > limit.rows ? `content ${rows}/${limit.rows} rows` : '',
    ].filter(Boolean);
    if (over.length === 0) return [];
    const detail = `Too long for the "${layout}" layout: ${over.join(', ')}.`;
    return [{ rule: 'too-long', layer: 'business-rule', slide: index + 1, detail } as const];
  });
}

/** Slides hold plain text, so markup would be shown to the audience as stray symbols. */
function checkMarkup({ slides }: GeneratedDeck): Finding[] {
  const markup = /<\/?[a-z][^>]*>|\*\*|^#{1,6}\s|```|\[[^\]]+\]\([^)]+\)/im;
  return slides.flatMap((slide, index) => {
    const found = markup.exec(textOf(slide));
    if (!found) return [];
    const detail = `Contains markup: "${found[0].trim()}".`;
    return [{ rule: 'stray-markup', layer: 'business-rule', slide: index + 1, detail } as const];
  });
}

// ---- Heuristics ----

const wordsOf = (text: string) => new Set(text.toLowerCase().match(/\p{L}{3,}/gu) ?? []);

/** Flags slide pairs that share most of their words. Rephrased repetition goes unnoticed. */
function checkRepetition({ slides }: GeneratedDeck): Finding[] {
  const findings: Finding[] = [];
  const words = slides.map((slide) => wordsOf(textOf(slide)));
  words.forEach((current, index) => {
    const twin = words.findIndex((earlier, position) => {
      if (position >= index || current.size === 0) return false;
      const shared = [...current].filter((word) => earlier.has(word)).length;
      return shared / new Set([...current, ...earlier]).size >= 0.8;
    });
    if (twin !== -1) {
      const detail = `Nearly the same wording as slide ${twin + 1}.`;
      findings.push({ rule: 'repetition', layer: 'heuristic', slide: index + 1, detail });
    }
  });
  return findings;
}

const COMMON_WORDS: Record<DeckBrief['language'], readonly string[]> = {
  en: ['the', 'and', 'to', 'of', 'for', 'with', 'is', 'we', 'on', 'all', 'our', 'from', 'by'],
  es: ['el', 'la', 'los', 'de', 'y', 'para', 'con', 'en', 'que', 'una', 'del', 'por', 'se'],
  de: ['der', 'die', 'das', 'und', 'zu', 'mit', 'für', 'ist', 'wir', 'auf', 'von', 'den', 'ein'],
};

/** Counts very common words. Reliable for a whole deck, not for one sentence. */
function checkLanguage({ slides }: GeneratedDeck, { language }: DeckBrief): Finding[] {
  const words =
    slides
      .map(textOf)
      .join(' ')
      .toLowerCase()
      .match(/\p{L}+/gu) ?? [];
  const score = (candidate: DeckBrief['language']) =>
    words.filter((word) => COMMON_WORDS[candidate].includes(word)).length;
  const highest = Math.max(score('en'), score('es'), score('de'));
  if (score(language) > 0 && score(language) === highest) return [];
  const detail = `The text does not look like "${language}".`;
  return [{ rule: 'language', layer: 'heuristic', detail }];
}
