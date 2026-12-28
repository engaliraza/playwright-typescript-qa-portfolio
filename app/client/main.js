import { showDashboard } from './dashboard.js';
import { showEditor } from './editor.js';

const root = /** @type {HTMLElement} */ (document.getElementById('app'));

/** @type {import('./editor.js').EditorView | undefined} */
let editor;
let currentPath = location.pathname;
/** Counts page changes, so that a slow response can tell that the user has already moved on. */
let visit = 0;

/** @param {string} path */
function navigate(path) {
  history.pushState(null, '', path);
  void show();
}

async function show() {
  const thisVisit = ++visit;
  for (const dialog of document.querySelectorAll('dialog')) dialog.close();
  editor?.dispose();
  editor = undefined;
  const path = location.pathname;
  currentPath = path;
  const id = path.split('/')[4];
  if (id) {
    const opened = await showEditor(root, id, navigate, () => visit === thisVisit);
    if (visit !== thisVisit) return;
    editor = opened;
  } else {
    showDashboard(root, navigate);
  }
  root.querySelector('h1')?.focus();
}

window.addEventListener('popstate', () => {
  if (editor?.hasUnsavedChanges()) {
    // Stay on the editor's address while the user decides what to do with their changes.
    history.pushState(null, '', currentPath);
    void editor.close();
    return;
  }
  void show();
});

void show();
