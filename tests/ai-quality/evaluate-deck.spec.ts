import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { SlideContent } from '../../app/shared/contracts.ts';
import { PILOT_BRIEF } from '../../framework/ai-quality/brief.ts';
import { evaluateDeck, type ModelReply } from '../../framework/ai-quality/evaluate-deck.ts';

/**
 * These tests check the evaluator itself with synthetic replies. No AI service is called.
 *
 * Each defective reply is a valid one with a single change, and each test compares the complete
 * list of rules that fired. So a rule that stays silent fails the test, and so does a rule that
 * fires without a reason.
 */
interface Deck {
  theme: string;
  slides: (SlideContent & { section: string })[];
}

const load = (name: string): Deck =>
  JSON.parse(
    readFileSync(
      path.join(import.meta.dirname, `../../fixtures/ai-responses/${name}.json`),
      'utf8',
    ),
  ) as Deck;

const complete = (value: unknown): ModelReply => ({
  finishReason: 'stop',
  text: JSON.stringify(value),
});

/** A valid deck with one deliberate change. */
function deckWith(change: (deck: Deck, slide: (number: number) => Deck['slides'][number]) => void) {
  const deck = load('valid-concise');
  change(deck, (number) => {
    const slide = deck.slides[number - 1];
    if (!slide) throw new Error(`The fixture has no slide ${number}.`);
    return slide;
  });
  return complete(deck);
}

const rulesFor = (reply: ModelReply) =>
  evaluateDeck(reply, PILOT_BRIEF).findings.map(({ rule, slide }) =>
    slide === undefined ? rule : `${rule} on slide ${slide}`,
  );

test.describe('acceptable variation', () => {
  for (const name of ['valid-concise', 'valid-narrative', 'valid-results-first']) {
    test(`${name}: different wording, order and layouts raise no findings`, () => {
      expect(evaluateDeck(complete(load(name)), PILOT_BRIEF)).toEqual({
        verdict: 'needs-human-review',
        findings: [],
      });
    });
  }

  const phrasings = [
    'Setup time fell from 9 to 4 days',
    'Setup time fell from 9 days to 4',
    'All 14 pilot sites are live, with a 4-day setup',
    '92 percent of schedules needed no correction in 2026.',
  ];
  for (const phrasing of phrasings) {
    test(`approved figures are recognised in "${phrasing}"`, () => {
      expect(rulesFor(deckWith((_, slide) => (slide(3).body = phrasing)))).toEqual([]);
    });
  }

  test('the valid replies really are different from each other', () => {
    const titles = ['valid-concise', 'valid-narrative', 'valid-results-first'].flatMap((name) =>
      load(name).slides.map((slide) => slide.title),
    );
    expect(new Set(titles).size).toBe(titles.length);
  });
});

test.describe('structure: exact checks that reject the deck', () => {
  const cases: { problem: string; reply: ModelReply; rules: string[] }[] = [
    {
      problem: 'a reply that was cut off',
      reply: { finishReason: 'length', text: complete(load('valid-concise')).text.slice(0, 400) },
      rules: ['reply-truncated'],
    },
    {
      problem: 'a reply that is not JSON',
      reply: { finishReason: 'stop', text: 'Sure! Here are your slides:\n1. Introduction' },
      rules: ['not-json'],
    },
    {
      problem: 'JSON without slides',
      reply: complete({ theme: 'harbor', pages: [] }),
      rules: ['wrong-shape'],
    },
    {
      problem: 'an unknown layout',
      reply: deckWith((_, slide) => Object.assign(slide(3), { layout: 'three-column' })),
      rules: ['wrong-shape on slide 3'],
    },
    {
      problem: 'one slide too many',
      reply: deckWith((deck, slide) =>
        deck.slides.splice(2, 0, {
          ...slide(2),
          title: 'Who took part',
          body: 'Planners, site leads and regional managers',
        }),
      ),
      rules: ['slide-count'],
    },
    {
      problem: 'a missing required section',
      reply: deckWith((_, slide) => Object.assign(slide(4), { section: 'results' })),
      rules: ['missing-section'],
    },
    {
      problem: 'a missing title',
      reply: deckWith((_, slide) => Object.assign(slide(2), { title: '  ' })),
      rules: ['missing-title on slide 2'],
    },
    {
      problem: 'empty content',
      reply: deckWith((_, slide) => Object.assign(slide(4), { body: '' })),
      rules: ['empty-content on slide 4'],
    },
  ];

  for (const { problem, reply, rules } of cases) {
    test(problem, () => {
      expect(rulesFor(reply)).toEqual(rules);
      expect(evaluateDeck(reply, PILOT_BRIEF).verdict).toBe('rejected');
    });
  }
});

test.describe('business rules: exact checks that reject the deck', () => {
  const cases: { problem: string; reply: ModelReply; rules: string[] }[] = [
    {
      problem: 'a figure that is not in the source material',
      reply: deckWith((_, slide) => (slide(3).body = slide(3).body.replace('92%', '98%'))),
      rules: ['unsupported-figure on slide 3'],
    },
    {
      problem: 'an unknown amount of something the source counts',
      reply: deckWith((_, slide) => (slide(3).body = 'Live at 15 sites')),
      rules: ['unsupported-figure on slide 3'],
    },
    {
      problem: 'more short bullet points than the layout has room for',
      reply: deckWith((_, slide) => (slide(2).body = 'Train the leads\n'.repeat(9))),
      rules: ['too-long on slide 2'],
    },
    {
      problem: 'text that is far too long',
      reply: deckWith((_, slide) => (slide(2).body = 'Every site has its own plan. '.repeat(20))),
      rules: ['too-long on slide 2'],
    },
    {
      problem: 'text that fits one layout but overflows another',
      reply: deckWith((_, slide) => {
        slide(4).layout = 'quote';
        slide(4).body =
          'Sites with older network equipment, and training in the busy season for every new team';
      }),
      rules: ['too-long on slide 4'],
    },
    {
      problem: 'a product name in the wrong capitalisation',
      reply: deckWith((_, slide) => (slide(1).title = 'HarborLine pilot: results and next step')),
      rules: ['brand on slide 1'],
    },
    {
      problem: 'a banned marketing phrase',
      reply: deckWith((_, slide) => (slide(3).title = 'World-class setup')),
      rules: ['brand on slide 3'],
    },
    {
      problem: 'a theme outside the brand',
      reply: deckWith((deck) => (deck.theme = 'graphite')),
      rules: ['brand'],
    },
    {
      problem: 'a missing closing line',
      reply: deckWith((_, slide) => (slide(5).body = 'Approve the rollout')),
      rules: ['brand'],
    },
    {
      problem: 'formatting symbols that the audience would see',
      reply: deckWith((_, slide) => (slide(4).title = '**What could slow us down**')),
      rules: ['stray-markup on slide 4'],
    },
  ];

  for (const { problem, reply, rules } of cases) {
    test(problem, () => {
      expect(rulesFor(reply)).toEqual(rules);
      expect(evaluateDeck(reply, PILOT_BRIEF).verdict).toBe('rejected');
    });
  }
});

test.describe('heuristics: estimates that ask for a closer look but do not reject', () => {
  for (const [problem, body] of [
    ['an approved number with the wrong unit', 'Live at 9 sites'],
    ['an unknown number that may be harmless', 'Phase 2 starts in spring'],
  ] as const) {
    test(problem, () => {
      const reply = deckWith((_, slide) => (slide(3).body = body));
      expect(evaluateDeck(reply, PILOT_BRIEF)).toMatchObject({
        verdict: 'needs-human-review',
        findings: [{ rule: 'unknown-number', slide: 3 }],
      });
    });
  }

  test('a slide that repeats another one', () => {
    const reply = deckWith((_, slide) => {
      slide(4).title = 'How the pilot was run';
      slide(4).body = slide(2).body;
    });
    expect(evaluateDeck(reply, PILOT_BRIEF)).toMatchObject({
      verdict: 'needs-human-review',
      findings: [{ rule: 'repetition', slide: 4 }],
    });
  });

  test('a deck in the wrong language', () => {
    expect(evaluateDeck(complete(load('wrong-language')), PILOT_BRIEF)).toMatchObject({
      verdict: 'needs-human-review',
      findings: [{ rule: 'language' }],
    });
  });
});

/**
 * Replies that are wrong and still raise no findings. They are kept as tests so that the limits of
 * automated checking are visible, and so that an improvement will show up here.
 */
test.describe('known blind spots: wrong decks that these checks accept', () => {
  test('a correct figure attached to the wrong fact', () => {
    const reply = deckWith(
      (_, slide) => (slide(3).body = 'Setup time rose from 4 days to 9 days\nLive at 14 sites'),
    );
    expect(rulesFor(reply)).toEqual([]);
  });

  test('a misspelled product name', () => {
    const reply = deckWith((_, slide) => (slide(2).title = 'How we introduced Harborlime'));
    expect(rulesFor(reply)).toEqual([]);
  });

  test('an unsupported claim without digits', () => {
    const reply = deckWith(
      (_, slide) => (slide(3).body = 'Nearly every site doubled its output within a week'),
    );
    expect(rulesFor(reply)).toEqual([]);
  });

  test('a slide whose content does not match its section', () => {
    const reply = deckWith((_, slide) => {
      slide(4).title = 'Lunch options near the office';
      slide(4).body = 'A bakery, a noodle bar and a salad place';
    });
    expect(rulesFor(reply)).toEqual([]);
  });
});
