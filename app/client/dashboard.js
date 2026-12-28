import {
  dashboardPath,
  deletePresentation,
  editorPath,
  listPresentations,
  RequestError,
} from './api.js';
import { confirmDeleteDialog, createDialog } from './dialogs.js';
import { h, notify } from './dom.js';
import { THEME_NAMES } from './slide-view.js';

/** @typedef {import('../shared/contracts.ts').PresentationSummary} PresentationSummary */

/**
 * @param {HTMLElement} root
 * @param {(path: string) => void} navigate
 */
export function showDashboard(root, navigate) {
  document.title = 'Presentations - Deckwright';
  const content = h('div', { class: 'dashboard-content' });

  const create = async () => {
    const created = await createDialog();
    if (created) navigate(editorPath(created.id));
  };
  const newButton = h(
    'button',
    { type: 'button', class: 'primary', click: create },
    'New presentation',
  );

  /** @param {PresentationSummary} item */
  const remove = async (item) => {
    if (!(await confirmDeleteDialog(item.name))) return;
    try {
      await deletePresentation(item.id);
      notify(`“${item.name}” deleted`);
      await load();
      newButton.focus();
    } catch (error) {
      notify(error instanceof RequestError ? error.message : 'The presentation was not deleted.');
    }
  };

  /** @param {PresentationSummary} item */
  const card = (item) =>
    h(
      'li',
      { class: 'card', 'data-theme': item.theme },
      h('span', { class: 'card-swatch', 'data-theme': item.theme, 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'card-text' },
        h(
          'h2',
          {},
          h(
            'a',
            {
              href: editorPath(item.id),
              click: (/** @type {MouseEvent} */ event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.preventDefault();
                navigate(editorPath(item.id));
              },
            },
            item.name,
          ),
        ),
        h(
          'p',
          {},
          `${item.slideCount} ${item.slideCount === 1 ? 'slide' : 'slides'}, ${THEME_NAMES[item.theme]} theme`,
        ),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'quiet',
          'aria-label': `Delete ${item.name}`,
          click: () => remove(item),
        },
        'Delete',
      ),
    );

  const load = async () => {
    content.replaceChildren(
      h('p', { role: 'status', 'aria-label': 'Loading' }, 'Loading presentations…'),
    );
    try {
      const items = await listPresentations();
      content.replaceChildren(
        items.length === 0
          ? h(
              'div',
              { class: 'empty' },
              h('h2', {}, 'No presentations yet'),
              h('p', {}, 'Create one from scratch, then add slides from the template library.'),
            )
          : h('ul', { class: 'cards', 'aria-label': 'Presentations' }, ...items.map(card)),
      );
    } catch (error) {
      content.replaceChildren(
        h(
          'div',
          { class: 'empty', role: 'alert' },
          h('h2', {}, 'Presentations could not be loaded'),
          h('p', {}, error instanceof RequestError ? error.message : 'Something went wrong.'),
          h('button', { type: 'button', click: load }, 'Try again'),
        ),
      );
    }
  };

  root.replaceChildren(
    h(
      'header',
      { class: 'app-bar' },
      h(
        'a',
        { class: 'brand', href: dashboardPath },
        h('img', { src: '/assets/logo.svg', alt: '' }),
        'Deckwright',
      ),
    ),
    h(
      'main',
      { class: 'dashboard' },
      h(
        'div',
        { class: 'dashboard-head' },
        h('h1', { tabindex: '-1' }, 'Presentations'),
        newButton,
      ),
      content,
    ),
  );
  void load();
}
