import { createPresentation, generateSlides, listTemplates, RequestError } from './api.js';
import { h } from './dom.js';
import { optionsFrom, slidePicture, THEME_NAMES } from './slide-view.js';

/** @typedef {import('../shared/contracts.ts').SlideContent} SlideContent */
/** @typedef {import('../shared/contracts.ts').Template} Template */
/** @typedef {import('../shared/contracts.ts').ThemeId} ThemeId */

/**
 * Opens a modal dialog and resolves when it closes. The native <dialog> element provides the focus
 * trap, the Escape key and the inert background. Focus returns to whatever opened the dialog.
 *
 * @template T
 * @param {string} title
 * @param {(close: (result?: T) => void) => (Node | string)[]} build
 * @param {string} [size]
 * @returns {Promise<T | undefined>}
 */
function openDialog(title, build, size = '') {
  const opener = document.activeElement;
  return new Promise((resolve) => {
    /** @type {T | undefined} */
    let result;
    const dialog = h(
      'dialog',
      {
        class: `dialog ${size}`,
        'aria-labelledby': 'dialog-title',
        close: () => {
          dialog.remove();
          if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
          resolve(result);
        },
      },
      h('h2', { id: 'dialog-title' }, title),
      ...build((value) => {
        result = value;
        dialog.close();
      }),
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** @param {unknown} error */
const messageOf = (error) =>
  error instanceof RequestError ? error.message : 'Something went wrong. Try again.';

/** Creates a presentation and resolves with it, or with undefined when cancelled. */
export function createDialog() {
  return openDialog(
    'New presentation',
    (/** @type {(result?: import('./api.js').Presentation) => void} */ close) => {
      const error = h('p', { class: 'form-error', role: 'alert' });
      const name = h('input', {
        id: 'new-name',
        required: true,
        maxlength: '80',
        autocomplete: 'off',
        autofocus: true,
      });
      const theme = h('select', { id: 'new-theme' }, ...optionsFrom(THEME_NAMES, 'harbor'));
      const submit = h('button', { class: 'primary' }, 'Create');

      /** @param {SubmitEvent} event */
      const create = async (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        error.textContent = '';
        try {
          close(
            await createPresentation({
              name: name.value,
              theme: /** @type {ThemeId} */ (theme.value),
            }),
          );
        } catch (failure) {
          error.textContent = messageOf(failure);
          submit.disabled = false;
        }
      };
      return [
        h(
          'form',
          { submit: create },
          h('label', { for: 'new-name' }, 'Presentation name'),
          name,
          h('label', { for: 'new-theme' }, 'Theme'),
          theme,
          error,
          h(
            'div',
            { class: 'dialog-actions' },
            h('button', { type: 'button', click: () => close() }, 'Cancel'),
            submit,
          ),
        ),
      ];
    },
  );
}

/** @param {string} name */
export function confirmDeleteDialog(name) {
  return openDialog('Delete presentation?', (/** @type {(result?: boolean) => void} */ close) => [
    h('p', {}, `“${name}” will be permanently deleted.`),
    h(
      'div',
      { class: 'dialog-actions' },
      h('button', { type: 'button', autofocus: true, click: () => close(false) }, 'Cancel'),
      h(
        'button',
        { type: 'button', class: 'danger', click: () => close(true) },
        'Delete presentation',
      ),
    ),
  ]);
}

/** Resolves with the user's choice. Pressing Escape counts as "stay". */
export function unsavedChangesDialog() {
  return openDialog(
    'You have unsaved changes',
    (/** @type {(result?: 'save' | 'discard' | 'stay') => void} */ close) => [
      h('p', {}, 'Save your changes before you close this presentation?'),
      h(
        'div',
        { class: 'dialog-actions' },
        h('button', { type: 'button', click: () => close('stay') }, 'Keep editing'),
        h(
          'button',
          { type: 'button', class: 'danger', click: () => close('discard') },
          'Discard changes',
        ),
        h(
          'button',
          { type: 'button', class: 'primary', autofocus: true, click: () => close('save') },
          'Save and close',
        ),
      ),
    ],
  );
}

/**
 * Lets the user preview templates, then resolves with the chosen one.
 * @param {ThemeId} theme
 */
export function templateDialog(theme) {
  return openDialog(
    'Template library',
    (/** @type {(result?: Template) => void} */ close) => {
      const list = h('div', { class: 'template-list', role: 'group', 'aria-label': 'Templates' });
      const preview = h('div', { class: 'template-preview' });
      const insert = h('button', { type: 'button', class: 'primary' }, 'Insert template');
      /** @type {Template | undefined} */
      let selected;
      insert.addEventListener('click', () => close(selected));

      /** @param {Template} template */
      const select = (template) => {
        selected = template;
        for (const button of list.children) {
          button.setAttribute('aria-pressed', String(button.textContent === template.name));
        }
        preview.replaceChildren(
          h(
            'section',
            { 'aria-label': `Preview of ${template.name}` },
            h('p', {}, template.description),
            h(
              'ol',
              { class: 'preview-slides' },
              ...template.slides.map((slide) => h('li', {}, slidePicture(slide, theme))),
            ),
          ),
        );
      };

      /** @param {Template[]} templates */
      const show = (templates) => {
        list.replaceChildren(
          ...templates.map((template) =>
            h('button', { type: 'button', click: () => select(template) }, template.name),
          ),
        );
        if (templates[0]) select(templates[0]);
        const first = list.firstElementChild;
        if (first instanceof HTMLElement) first.focus();
      };

      preview.replaceChildren(h('p', { role: 'status' }, 'Loading templates…'));
      insert.disabled = true;
      listTemplates().then(
        (templates) => {
          insert.disabled = false;
          show(templates);
        },
        (failure) =>
          preview.replaceChildren(
            h('p', { class: 'form-error', role: 'alert' }, messageOf(failure)),
          ),
      );
      return [
        h('div', { class: 'template-browser' }, list, preview),
        h(
          'div',
          { class: 'dialog-actions' },
          h('button', { type: 'button', click: () => close() }, 'Cancel'),
          insert,
        ),
      ];
    },
    'wide',
  );
}

/** Generates slides and resolves with them. Stays open when generation fails, so it can be retried. */
export function generateDialog() {
  return openDialog('Generate slides', (/** @type {(result?: SlideContent[]) => void} */ close) => {
    const error = h('p', { class: 'form-error', role: 'alert' });
    const progress = h('p', { role: 'status', 'aria-label': 'Generation progress' });
    const topic = h('input', {
      id: 'topic',
      required: true,
      maxlength: '120',
      autocomplete: 'off',
      autofocus: true,
    });
    const count = h(
      'select',
      { id: 'slide-count' },
      ...['3', '4', '5', '6'].map((value) => h('option', { value }, value)),
    );
    const submit = h('button', { class: 'primary' }, 'Generate');

    /** @param {SubmitEvent} event */
    const generate = async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      error.textContent = '';
      progress.textContent = 'Generating slides…';
      try {
        const reply = await generateSlides({
          topic: topic.value,
          slideCount: Number(count.value),
        });
        close(reply.slides);
      } catch (failure) {
        error.textContent = messageOf(failure);
        submit.textContent = 'Try again';
        submit.disabled = false;
      } finally {
        progress.textContent = '';
      }
    };
    return [
      h(
        'form',
        { submit: generate },
        h(
          'p',
          { class: 'hint' },
          'Demonstration only: replies come from a built-in simulator, not an AI service.',
        ),
        h('label', { for: 'topic' }, 'Topic'),
        topic,
        h('label', { for: 'slide-count' }, 'Number of slides'),
        count,
        progress,
        error,
        h(
          'div',
          { class: 'dialog-actions' },
          h('button', { type: 'button', click: () => close() }, 'Cancel'),
          submit,
        ),
      ),
    ];
  });
}
