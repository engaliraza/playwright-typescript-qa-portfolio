import { dashboardPath, getPresentation, RequestError, savePresentation } from './api.js';
import { hasSeededDefect } from './defects.js';
import { generateDialog, templateDialog, unsavedChangesDialog } from './dialogs.js';
import { h, notify } from './dom.js';
import { LAYOUT_NAMES, optionsFrom, slidePicture, THEME_NAMES } from './slide-view.js';

/** @typedef {import('../shared/contracts.ts').Presentation} Presentation */
/** @typedef {import('../shared/contracts.ts').Slide} Slide */
/** @typedef {import('../shared/contracts.ts').SlideContent} SlideContent */
/** @typedef {import('../shared/contracts.ts').Alignment} Alignment */
/** @typedef {import('../shared/contracts.ts').LayoutId} LayoutId */
/** @typedef {import('../shared/contracts.ts').ThemeId} ThemeId */

/**
 * @typedef {object} EditorView
 * @property {() => boolean} hasUnsavedChanges
 * @property {() => Promise<void>} close Asks about unsaved changes, then returns to the dashboard.
 * @property {() => void} dispose
 */

/**
 * @param {HTMLElement} root
 * @param {string} id
 * @param {(path: string) => void} navigate
 * @param {() => boolean} isCurrent False once the user has left. The page must not change after that.
 * @returns {Promise<EditorView | undefined>}
 */
export async function showEditor(root, id, navigate, isCurrent) {
  document.title = 'Opening presentation - Deckwright';
  root.replaceChildren(
    h(
      'main',
      { class: 'full-message' },
      h('p', { role: 'status', 'aria-label': 'Loading' }, 'Opening presentation…'),
    ),
  );
  try {
    const presentation = await getPresentation(id);
    return isCurrent() ? createEditor(root, presentation, navigate) : undefined;
  } catch (error) {
    if (!isCurrent()) return undefined;
    document.title = 'Could not open - Deckwright';
    root.replaceChildren(
      h(
        'main',
        { class: 'full-message', role: 'alert' },
        h('h1', { tabindex: '-1' }, 'This presentation could not be opened'),
        h('p', {}, error instanceof RequestError ? error.message : 'Something went wrong.'),
        h(
          'button',
          { type: 'button', click: () => navigate(dashboardPath) },
          'Back to presentations',
        ),
      ),
    );
    return undefined;
  }
}

/**
 * @param {HTMLElement} root
 * @param {Presentation} presentation
 * @param {(path: string) => void} navigate
 * @returns {EditorView}
 */
function createEditor(root, presentation, navigate) {
  /** @type {{ name: string, theme: ThemeId, slides: Slide[] }} */
  const draft = {
    name: presentation.name,
    theme: presentation.theme,
    slides: structuredClone(presentation.slides),
  };
  let revision = presentation.revision;
  let savedSnapshot = JSON.stringify(draft);
  let selected = 0;
  /** @type {'idle' | 'saving' | 'failed'} */
  let saveState = 'idle';
  /** @type {Promise<boolean> | undefined} */
  let saveInProgress;
  let isClosing = false;
  const textLocked = hasSeededDefect('text-locked-on-reopen') && presentation.revision > 1;

  const isDirty = () => JSON.stringify(draft) !== savedSnapshot;

  // ---- Elements that live as long as the editor ----

  const saveStatus = h('span', {
    class: 'save-status',
    role: 'status',
    'aria-label': 'Save status',
  });
  const errorBanner = h('div', { class: 'error-banner', role: 'alert' });
  const slideList = h('ol', { class: 'slide-list' });
  const stage = h('section', { class: 'stage', 'aria-label': 'Slide editor' });

  const nameInput = h('input', {
    class: 'name-input',
    'aria-label': 'Presentation name',
    maxlength: '80',
    autocomplete: 'off',
    input: () => {
      draft.name = nameInput.value;
      refreshStatus();
    },
  });
  nameInput.value = draft.name;

  const themeSelect = h(
    'select',
    {
      id: 'theme',
      change: () => {
        draft.theme = /** @type {ThemeId} */ (themeSelect.value);
        render();
      },
    },
    ...optionsFrom(THEME_NAMES, draft.theme),
  );

  // ---- Status and saving ----

  function refreshStatus() {
    // Undoing the unsaved edit also settles a failed save.
    if (saveState === 'failed' && !isDirty()) errorBanner.replaceChildren();
    const text =
      saveState === 'saving'
        ? 'Saving…'
        : saveState === 'failed' && isDirty()
          ? 'Not saved'
          : isDirty()
            ? 'Unsaved changes'
            : 'All changes saved';
    if (saveStatus.textContent !== text) saveStatus.textContent = text;
  }

  /**
   * Saves the presentation. While a save is running, further calls wait for that one.
   * @returns {Promise<boolean>} true when the presentation was saved
   */
  function save() {
    saveInProgress ??= sendSave().finally(() => {
      saveInProgress = undefined;
    });
    return saveInProgress;
  }

  async function sendSave() {
    saveState = 'saving';
    errorBanner.replaceChildren();
    refreshStatus();
    const snapshot = JSON.stringify(draft);
    try {
      const saved = await savePresentation(presentation.id, { ...draft, revision });
      revision = saved.revision;
      // Compare with what was sent. The user may have continued to type in the meantime.
      savedSnapshot = hasSeededDefect('typing-during-save-lost') ? JSON.stringify(draft) : snapshot;
      saveState = 'idle';
      notify('Presentation saved');
      return true;
    } catch (error) {
      if (hasSeededDefect('save-errors-swallowed')) {
        savedSnapshot = snapshot;
        saveState = 'idle';
        notify('Presentation saved');
        return true;
      }
      saveState = 'failed';
      errorBanner.replaceChildren(
        h(
          'p',
          {},
          h('strong', {}, 'Your changes were not saved. '),
          error instanceof RequestError ? error.message : 'Something went wrong. Try again.',
        ),
      );
      return false;
    } finally {
      refreshStatus();
    }
  }

  /** @returns {Promise<boolean>} true when the user may leave without losing work by accident */
  async function mayLeave() {
    if (!isDirty() || hasSeededDefect('unsaved-guard-disabled')) return true;
    const choice = await unsavedChangesDialog();
    if (choice !== 'save') return choice === 'discard';
    // A save that was already running does not contain edits made since, so save until all are in.
    while (isDirty()) if (!(await save())) return false;
    return true;
  }

  async function close() {
    if (isClosing) return;
    isClosing = true;
    try {
      if (await mayLeave()) navigate(dashboardPath);
    } finally {
      isClosing = false;
    }
  }

  // ---- Slide operations ----

  /** @param {SlideContent[]} slides */
  function insertSlides(slides) {
    if (slides.length === 0) return;
    const position = draft.slides.length === 0 ? 0 : selected + 1;
    draft.slides.splice(
      position,
      0,
      ...slides.map((slide) => ({ id: crypto.randomUUID(), ...slide })),
    );
    selected = position;
    render();
    focusSelectedSlide();
  }

  function duplicateSlide() {
    const slide = draft.slides[selected];
    if (!slide) return;
    const { id: _id, ...content } = slide;
    insertSlides([content]);
    notify('Slide duplicated');
  }

  function deleteSlide() {
    draft.slides.splice(selected, 1);
    selected = Math.max(0, Math.min(selected, draft.slides.length - 1));
    render();
    if (draft.slides.length > 0) focusSelectedSlide();
    else addSlideButton.focus();
    notify('Slide deleted');
  }

  /** @param {-1 | 1} offset */
  function moveSlide(offset) {
    const target = selected + offset;
    const slide = draft.slides[selected];
    if (!slide || target < 0 || target >= draft.slides.length) return;
    draft.slides.splice(selected, 1);
    draft.slides.splice(target, 0, slide);
    selected = target;
    render();
    focusSelectedSlide();
    notify(`Slide moved to position ${target + 1} of ${draft.slides.length}`);
  }

  /** @param {number} index */
  function selectSlide(index) {
    if (index < 0 || index >= draft.slides.length) return;
    selected = index;
    render();
    focusSelectedSlide();
  }

  function focusSelectedSlide() {
    const button = slideList.children[selected]?.querySelector('button');
    button?.focus();
  }

  async function insertTemplate() {
    const template = await templateDialog(draft.theme);
    if (template) {
      insertSlides(template.slides);
      notify(`“${template.name}” inserted`);
    }
  }

  async function generate() {
    const slides = await generateDialog();
    if (slides) {
      insertSlides(slides);
      notify('Slides generated and added to your presentation');
    }
  }

  const addSlideButton = h(
    'button',
    {
      type: 'button',
      click: () => insertSlides([{ layout: 'title-content', align: 'left', title: '', body: '' }]),
    },
    'Add slide',
  );

  // ---- Rendering ----

  /** @param {number} index */
  const slideLabel = (index) =>
    `Slide ${index + 1}: ${draft.slides[index]?.title.trim() || 'Untitled'}`;

  /**
   * Each slide is a captioned button. The picture sits outside the button and is hidden from
   * assistive technology, so the visible label and the accessible name are the same text
   * (WCAG 2.5.3). CSS extends the button over the picture to keep the whole tile clickable.
   */
  function renderSlideList() {
    slideList.replaceChildren(
      ...draft.slides.map((slide, index) =>
        h(
          'li',
          { class: 'slide-tile' },
          h(
            'button',
            {
              type: 'button',
              'aria-current': index === selected ? 'true' : false,
              'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
              click: () => selectSlide(index),
              keydown: (/** @type {KeyboardEvent} */ event) => {
                const offset = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
                if (offset === 0) return;
                event.preventDefault();
                if (event.altKey) moveSlide(offset);
                else selectSlide(index + offset);
              },
            },
            slideLabel(index),
          ),
          h('div', { 'aria-hidden': 'true' }, slidePicture(slide, draft.theme)),
        ),
      ),
    );
  }

  /** @param {Slide} slide */
  function renderStage(slide) {
    const fit = h('p', { class: 'fit-note', role: 'status', 'aria-label': 'Slide fit' });
    const checkFit = () => {
      const overflows = [title, body].some((field) => field.scrollHeight > field.clientHeight + 2);
      const text = overflows
        ? 'Some text does not fit on this slide. Shorten it or choose another layout.'
        : '';
      if (fit.textContent !== text) fit.textContent = text;
    };

    /**
     * @param {'title' | 'body'} field
     * @param {string} label
     * @param {string} placeholder
     */
    const textField = (field, label, placeholder) => {
      const element = h('textarea', {
        class: `slide-${field}`,
        'aria-label': label,
        placeholder,
        maxlength: field === 'title' ? '160' : '4000',
        readonly: textLocked,
        input: () => {
          slide[field] = element.value;
          const item = slideList.children[selected];
          const text = item?.querySelector(`.slide-${field}`);
          if (text) text.textContent = element.value;
          const caption = item?.querySelector('button');
          if (caption) caption.textContent = slideLabel(selected);
          checkFit();
          refreshStatus();
        },
      });
      element.value = slide[field];
      return element;
    };
    const title = textField('title', 'Slide title', 'Add a title');
    const body = textField('body', 'Slide content', 'Add content');

    const layout = h(
      'select',
      {
        id: 'layout',
        change: () => {
          slide.layout = /** @type {LayoutId} */ (layout.value);
          render();
          document.getElementById('layout')?.focus();
        },
      },
      ...optionsFrom(LAYOUT_NAMES, slide.layout),
    );

    /** @param {Alignment} align */
    const alignButton = (align) =>
      h(
        'button',
        {
          type: 'button',
          id: `align-${align}`,
          'aria-pressed': String(slide.align === align),
          click: () => {
            slide.align = align;
            render();
            document.getElementById(`align-${align}`)?.focus();
          },
        },
        `Align ${align}`,
      );

    stage.replaceChildren(
      h(
        'div',
        { class: 'toolbar', role: 'group', 'aria-label': 'Slide tools' },
        h('label', { for: 'layout' }, 'Layout'),
        layout,
        h(
          'span',
          { class: 'button-group', role: 'group', 'aria-label': 'Text alignment' },
          alignButton('left'),
          alignButton('center'),
          alignButton('right'),
        ),
        h(
          'span',
          { class: 'button-group' },
          h(
            'button',
            { type: 'button', disabled: selected === 0, click: () => moveSlide(-1) },
            'Move up',
          ),
          h(
            'button',
            {
              type: 'button',
              disabled: selected === draft.slides.length - 1,
              click: () => moveSlide(1),
            },
            'Move down',
          ),
        ),
        h(
          'span',
          { class: 'button-group' },
          h('button', { type: 'button', click: duplicateSlide }, 'Duplicate slide'),
          h('button', { type: 'button', click: deleteSlide }, 'Delete slide'),
        ),
      ),
      h(
        'div',
        { class: 'slide-frame canvas' },
        h(
          'div',
          {
            class: 'slide',
            role: 'group',
            'aria-label': 'Current slide',
            'data-layout': slide.layout,
            'data-align': slide.align,
            'data-theme': draft.theme,
          },
          title,
          body,
        ),
      ),
      fit,
    );
    checkFit();
  }

  function render() {
    renderSlideList();
    const slide = draft.slides[selected];
    if (slide) {
      renderStage(slide);
    } else {
      stage.replaceChildren(
        h(
          'div',
          { class: 'empty' },
          h('h2', {}, 'This presentation has no slides'),
          h('p', {}, 'Add a blank slide or insert a set from the template library.'),
        ),
      );
    }
    refreshStatus();
  }

  // ---- Page-level behaviour ----

  /** @param {KeyboardEvent} event */
  const saveShortcut = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (!document.querySelector('dialog[open]')) void save();
    }
  };
  /** @param {BeforeUnloadEvent} event */
  const warnBeforeUnload = (event) => {
    if (isDirty()) event.preventDefault();
  };
  window.addEventListener('keydown', saveShortcut);
  window.addEventListener('beforeunload', warnBeforeUnload);

  document.title = `${presentation.name} - Deckwright`;
  root.replaceChildren(
    h(
      'header',
      { class: 'app-bar editor-bar' },
      h('button', { type: 'button', click: close }, 'Close presentation'),
      nameInput,
      saveStatus,
      h('label', { for: 'theme' }, 'Theme'),
      themeSelect,
      h('button', { type: 'button', click: generate }, 'Generate slides'),
      h('button', { type: 'button', class: 'primary', click: save }, 'Save'),
    ),
    errorBanner,
    h(
      'main',
      { class: 'editor' },
      h('h1', { class: 'visually-hidden', tabindex: '-1' }, 'Presentation editor'),
      h(
        'nav',
        { class: 'slides-panel', 'aria-label': 'Slides' },
        h(
          'div',
          { class: 'panel-actions' },
          addSlideButton,
          h('button', { type: 'button', click: insertTemplate }, 'Insert from library'),
        ),
        slideList,
      ),
      stage,
    ),
  );
  render();

  return {
    hasUnsavedChanges: () => isDirty() && !hasSeededDefect('unsaved-guard-disabled'),
    close,
    dispose: () => {
      window.removeEventListener('keydown', saveShortcut);
      window.removeEventListener('beforeunload', warnBeforeUnload);
    },
  };
}
