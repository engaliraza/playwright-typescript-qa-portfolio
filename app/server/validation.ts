import type {
  Alignment,
  CreatePresentationRequest,
  GenerateRequest,
  LayoutId,
  Slide,
  SlideContent,
  ThemeId,
  UpdatePresentationRequest,
} from '../shared/contracts.ts';
import { invalid } from './errors.ts';

const LAYOUTS: readonly LayoutId[] = ['title', 'title-content', 'split', 'quote'];
const THEMES: readonly ThemeId[] = ['harbor', 'graphite', 'orchard'];
const ALIGNMENTS: readonly Alignment[] = ['left', 'center', 'right'];

export const LIMITS = { name: 80, title: 160, body: 4000, slides: 60, topic: 160 } as const;

type Json = Record<string, unknown>;

export function asObject(value: unknown, label: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(`${label} must be an object.`);
  }
  return value as Json;
}

function asText(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string') throw invalid(`${label} must be text.`);
  if (value.length > max) throw invalid(`${label} must be ${max} characters or fewer.`);
  return value;
}

function asRequiredText(value: unknown, label: string, max: number): string {
  const text = asText(value, label, max).trim();
  if (text === '') throw invalid(`${label} is required.`);
  return text;
}

function asOneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  const match = allowed.find((option) => option === value);
  if (match === undefined) throw invalid(`${label} must be one of: ${allowed.join(', ')}.`);
  return match;
}

export function parseSlideContent(value: unknown, label: string): SlideContent {
  const slide = asObject(value, label);
  return {
    layout: asOneOf(slide['layout'], LAYOUTS, `${label} layout`),
    align: asOneOf(slide['align'], ALIGNMENTS, `${label} alignment`),
    title: asText(slide['title'], `${label} title`, LIMITS.title),
    body: asText(slide['body'], `${label} content`, LIMITS.body),
  };
}

function parseSlides(value: unknown): Slide[] {
  if (!Array.isArray(value)) throw invalid('Slides must be a list.');
  if (value.length > LIMITS.slides) {
    throw invalid(`A presentation can have at most ${LIMITS.slides} slides.`);
  }
  const slides = value.map((item: unknown, index) => {
    const label = `Slide ${index + 1}`;
    const id = asRequiredText(asObject(item, label)['id'], `${label} id`, 64);
    return { id, ...parseSlideContent(item, label) };
  });
  if (new Set(slides.map((slide) => slide.id)).size !== slides.length) {
    throw invalid('Slide ids must be unique.');
  }
  return slides;
}

export function parseCreate(value: unknown): Required<CreatePresentationRequest> {
  const body = asObject(value, 'Request body');
  return {
    name: asRequiredText(body['name'], 'Presentation name', LIMITS.name),
    theme: body['theme'] === undefined ? 'harbor' : asOneOf(body['theme'], THEMES, 'Theme'),
  };
}

export function parseUpdate(value: unknown): UpdatePresentationRequest {
  const body = asObject(value, 'Request body');
  const revision = body['revision'];
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1) {
    throw invalid('Revision must be a positive whole number.');
  }
  return {
    name: asRequiredText(body['name'], 'Presentation name', LIMITS.name),
    theme: asOneOf(body['theme'], THEMES, 'Theme'),
    slides: parseSlides(body['slides']),
    revision,
  };
}

export function parseGenerate(value: unknown): GenerateRequest {
  const body = asObject(value, 'Request body');
  const slideCount = body['slideCount'];
  if (typeof slideCount !== 'number' || !Number.isInteger(slideCount)) {
    throw invalid('Slide count must be a whole number.');
  }
  if (slideCount < 3 || slideCount > 6) throw invalid('Slide count must be between 3 and 6.');
  return { topic: asRequiredText(body['topic'], 'Topic', LIMITS.topic), slideCount };
}
