import { h } from './dom.js';

/** @typedef {import('../shared/contracts.ts').SlideContent} SlideContent */
/** @typedef {import('../shared/contracts.ts').LayoutId} LayoutId */
/** @typedef {import('../shared/contracts.ts').ThemeId} ThemeId */

/** @type {Record<LayoutId, string>} */
export const LAYOUT_NAMES = {
  title: 'Title slide',
  'title-content': 'Title and content',
  split: 'Title beside content',
  quote: 'Quote',
};

/** @type {Record<ThemeId, string>} */
export const THEME_NAMES = { harbor: 'Harbor', graphite: 'Graphite', orchard: 'Orchard' };

/**
 * A read-only picture of a slide, used for thumbnails and template previews. It shares its styles
 * with the editable slide, so both always look the same.
 *
 * @param {SlideContent} slide
 * @param {ThemeId} theme
 */
export function slidePicture(slide, theme) {
  return h(
    'span',
    { class: 'slide-frame' },
    h(
      'span',
      {
        class: 'slide',
        'data-layout': slide.layout,
        'data-align': slide.align,
        'data-theme': theme,
      },
      h('span', { class: 'slide-title' }, slide.title),
      h('span', { class: 'slide-body' }, slide.body),
    ),
  );
}

/**
 * @param {Record<string, string>} names
 * @param {string} selected
 */
export const optionsFrom = (names, selected) =>
  Object.entries(names).map(([value, name]) =>
    h('option', { value, selected: value === selected }, name),
  );
