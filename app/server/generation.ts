import { setTimeout as delay } from 'node:timers/promises';
import type { GenerateRequest, SlideContent } from '../shared/contracts.ts';
import { HttpError } from './errors.ts';
import { asObject, parseSlideContent } from './validation.ts';

/**
 * A simulated text-generation service. It never calls a network API and costs nothing.
 *
 * It replies the way a real model does: raw text plus a finish reason, with wording that varies
 * between prompts. The same prompt always produces the same reply, so tests are repeatable.
 */
export type GenerationScenario =
  'variation-1' | 'variation-2' | 'variation-3' | 'timeout' | 'malformed' | 'partial';

interface ModelReply {
  finishReason: 'stop' | 'length';
  text: string;
}

export interface GenerationOptions {
  timeoutMs: number;
  latencyMs: number;
  scenario?: GenerationScenario | undefined;
}

type Outline = (topic: string) => SlideContent[];

const OUTLINES: Record<'variation-1' | 'variation-2' | 'variation-3', Outline> = {
  'variation-1': (topic) => [
    { layout: 'title', align: 'left', title: topic, body: 'An overview for the project team' },
    {
      layout: 'title-content',
      align: 'left',
      title: 'Why it matters now',
      body: 'The need is clear\nThe current approach takes too long\nThe team is ready to start',
    },
    {
      layout: 'split',
      align: 'left',
      title: 'Our approach',
      body: 'Start small\nMeasure the result\nExpand what works',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'Risks to manage',
      body: 'Competing priorities\nLimited time for training',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'Who is involved',
      body: 'Sponsor\nProject lead\nPilot group',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'Next steps',
      body: 'Confirm the owner\nAgree the date of the first review',
    },
  ],
  'variation-2': (topic) => [
    { layout: 'title', align: 'center', title: topic, body: 'Where we are and where we go next' },
    {
      layout: 'split',
      align: 'left',
      title: 'The problem',
      body: 'Work is duplicated between teams\nDecisions wait for information',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'What we propose',
      body: 'One shared plan\nOne weekly checkpoint\nOne place for decisions',
    },
    {
      layout: 'quote',
      align: 'center',
      title: 'Make the next step obvious, and people will take it.',
      body: 'Project principle',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'What could go wrong',
      body: 'Unclear ownership\nToo many changes at once',
    },
    {
      layout: 'split',
      align: 'left',
      title: 'What we need from you',
      body: 'A named decision maker\nTime with the pilot group',
    },
  ],
  'variation-3': (topic) => [
    { layout: 'title', align: 'left', title: topic, body: 'A proposal in plain language' },
    {
      layout: 'title-content',
      align: 'left',
      title: 'In one minute',
      body: 'What we want to change\nWho benefits\nWhat it will take',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'How it will work',
      body: 'Prepare\nPilot\nReview\nRoll out',
    },
    {
      layout: 'split',
      align: 'left',
      title: 'How we will measure it',
      body: 'Time saved each week\nQuestions answered first time',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'Open questions',
      body: 'Which team goes first?\nWho signs off the pilot?',
    },
    {
      layout: 'title-content',
      align: 'left',
      title: 'Decision requested',
      body: 'Approve a four-week pilot',
    },
  ],
};

const VARIATIONS = ['variation-1', 'variation-2', 'variation-3'] as const;

function variationFor(topic: string): (typeof VARIATIONS)[number] {
  const checksum = [...topic].reduce((sum, character) => sum + (character.codePointAt(0) ?? 0), 0);
  return VARIATIONS[checksum % VARIATIONS.length] ?? 'variation-1';
}

async function simulateModel(
  { topic, slideCount }: GenerateRequest,
  { scenario, latencyMs }: GenerationOptions,
  signal: AbortSignal,
): Promise<ModelReply> {
  // A timeout is simulated by a reply that would arrive long after any reasonable deadline.
  await delay(scenario === 'timeout' ? 10 * 60_000 : latencyMs, undefined, { signal });

  const outline =
    scenario === 'variation-1' || scenario === 'variation-2' || scenario === 'variation-3'
      ? scenario
      : variationFor(topic);
  const slides = OUTLINES[outline](topic).slice(0, slideCount);
  const text = JSON.stringify({ slides });

  if (scenario === 'malformed') return { finishReason: 'stop', text: text.slice(0, -20) };
  if (scenario === 'partial') {
    return { finishReason: 'length', text: JSON.stringify({ slides: slides.slice(0, 2) }) };
  }
  return { finishReason: 'stop', text };
}

function parseReply(reply: ModelReply, expectedSlides: number): SlideContent[] {
  if (reply.finishReason === 'length') {
    throw new HttpError(
      502,
      'GENERATION_INCOMPLETE',
      'Only part of the presentation was generated, so nothing was added. Try again.',
    );
  }
  let slides: SlideContent[];
  try {
    const list = asObject(JSON.parse(reply.text), 'Reply')['slides'];
    if (!Array.isArray(list)) throw new Error('Reply has no slide list.');
    slides = list.map((slide, index) => parseSlideContent(slide, `Slide ${index + 1}`));
  } catch {
    throw new HttpError(
      502,
      'GENERATION_INVALID',
      'The generated slides could not be read, so nothing was added. Try again.',
    );
  }
  if (slides.length !== expectedSlides || slides.some((slide) => slide.title.trim() === '')) {
    throw new HttpError(
      502,
      'GENERATION_INCOMPLETE',
      'Only part of the presentation was generated, so nothing was added. Try again.',
    );
  }
  return slides;
}

export async function generateSlides(
  request: GenerateRequest,
  options: GenerationOptions,
): Promise<SlideContent[]> {
  let reply: ModelReply;
  try {
    reply = await simulateModel(request, options, AbortSignal.timeout(options.timeoutMs));
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new HttpError(
        504,
        'GENERATION_TIMEOUT',
        'Generation took too long, so nothing was added. Try again.',
      );
    }
    throw error;
  }
  return parseReply(reply, request.slideCount);
}
