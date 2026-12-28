/**
 * Creates an element. Text is always set as text, never as HTML, so user content cannot inject
 * markup.
 *
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, string | boolean | ((event: any) => void)>} [attributes]
 * @param {...(Node | string)} children
 * @returns {HTMLElementTagNameMap[K]}
 */
export function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === 'function') element.addEventListener(name, value);
    else if (value === true) element.setAttribute(name, '');
    else if (value !== false) element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let clearTimer;

/**
 * Shows a short message and announces it to screen readers.
 * @param {string} message
 */
export function notify(message) {
  const region = /** @type {HTMLElement} */ (document.getElementById('notifications'));
  clearTimeout(clearTimer);
  region.replaceChildren(h('p', { class: 'toast' }, message));
  clearTimer = setTimeout(() => region.replaceChildren(), 6000);
}
