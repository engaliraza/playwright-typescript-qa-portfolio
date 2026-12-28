/**
 * Seeded defects for the defect-detection suite.
 *
 * The server adds the meta tag only when test support is enabled, and only for a workspace that
 * asked for it. In normal use this always returns false.
 *
 * @param {'text-locked-on-reopen' | 'unsaved-guard-disabled' | 'save-errors-swallowed' | 'invalid-data-accepted' | 'typing-during-save-lost'} name
 */
export function hasSeededDefect(name) {
  const meta = document.querySelector('meta[name="deckwright-seeded-defect"]');
  return meta?.getAttribute('content') === name;
}
