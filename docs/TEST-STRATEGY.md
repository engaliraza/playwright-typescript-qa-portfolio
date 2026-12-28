# Test strategy

## Principles

1. **Start from what can go wrong for the user.** In a presentation editor, losing work comes first.
2. **Check the outcome, not the announcement.** A saved presentation is one that can be reopened.
3. **Test each risk at the cheapest level that can reveal it.** Input rules are checked through the
   API in milliseconds. The browser is used for what only a browser can show.
4. **A test has to prove that it can fail.** See [DEFECT-DETECTION.md](DEFECT-DETECTION.md).
5. **An unstable test is a defect.** It gets fixed or removed, not retried until it passes.

## What is covered, and where

| Risk                                                    |                  API                  | Browser | Seeded defect |
| ------------------------------------------------------- | :-----------------------------------: | :-----: | :-----------: |
| Saved work is lost, outdated or duplicated              |                   ✓                   |    ✓    |       ✓       |
| Formatting is lost                                      |                   ✓                   |    ✓    |       ✓       |
| Reopened content cannot be edited                       |                                       |    ✓    |       ✓       |
| A failed or interrupted save goes unnoticed             |                                       |    ✓    |       ✓       |
| Newer work is overwritten by an older copy              |                   ✓                   |    ✓    |               |
| Unsaved changes are discarded                           |                                       |    ✓    |       ✓       |
| Work is lost while the server is slow                   |                                       |    ✓    |       ✓       |
| Damaged data opens as an empty deck                     |                                       |    ✓    |       ✓       |
| Generation fails, or returns only a part                |                   ✓                   |    ✓    |       ✓       |
| Generated text does not fit the slide                   |                                       |    ✓    |               |
| Slides are duplicated, deleted or reordered incorrectly |                                       |    ✓    |               |
| Wrong or unexpected template is inserted                |                                       |    ✓    |               |
| Invalid requests are stored                             |                   ✓                   |         |               |
| One workspace can read another                          |                   ✓                   |         |               |
| Keyboard users cannot complete a task                   |                                       |    ✓    |               |
| Contrast, labels, dialog semantics                      |                                       |    ✓    |               |
| Generated content breaks the brief                      | [AI-quality checks](AI-VALIDATION.md) |         |               |

## Suites

- **Smoke** (`@smoke`): saving and reopening, a failed save, unsaved changes, generation with its failures,
  and one storage check through the API. If one of these fails, further testing makes little sense.
- **Regression:** everything, in all configured browsers.
- **Defect detection:** a separate run that checks the tests themselves.

## Not covered

- **Native applications.** Nothing here was run in PowerPoint, on macOS or on a phone. The narrow
  browser window checks the layout and not a device. WebKit is the engine behind Safari, but a pass in
  Playwright's WebKit build is not a pass in Safari.
- **Accessibility beyond automation.** The scan finds only part of all WCAG problems. No screen
  reader was used.
- **Performance, load and security testing,** apart from basic input checks.
- **Visual comparison.** Layout is checked by position and overflow. Screenshots are not compared
  with a baseline, because fonts differ between operating systems.
- **Recovery after a server crash.** The tests never restart the server.
- **Playwright's WebKit does not reliably show the browser's own warning** when a tab with unsaved edits is
  closed. One test is skipped there. Another one checks the same rule without the dialog.
- **Localisation.** The interface exists in English only.
