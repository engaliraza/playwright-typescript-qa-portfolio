# The flagship test

[`tests/e2e/presentation-persistence.spec.ts`](../tests/e2e/presentation-persistence.spec.ts)

> An edited presentation keeps its content, formatting and editability after it is saved, closed and
> reopened.

Run it with `npm run test:flagship`.

## The risk it protects against

A user spends an hour on a presentation, sees "All changes saved", and closes it. The next morning
the work is missing, out of date, stripped of its formatting, or can no longer be edited. For a
presentation product this is about the worst thing that can happen: the work is gone, it is usually
noticed too late to recover, and it destroys trust in every later "saved" message.

It is also a defect that a shallow test cannot see, because the screen looks right at the moment of
saving.

## What makes it fail

These five were proven by switching each defect on and running the unmodified test
(`npm run test:defects`):

| Defect in the product                              | What the test reports                             |
| -------------------------------------------------- | ------------------------------------------------- |
| Save reports success but stores nothing            | No slides after reopening                         |
| Saving stores a duplicate slide                    | A fourth slide after reopening                    |
| Layout, alignment and theme are not stored         | All three, each with the value it found           |
| The reopened text is read-only                     | The content is `readOnly`                         |
| A later edit is saved, but the old version returns | The text of the first edit in place of the second |

By design it should also fail when the save request is rejected, when the client sends incomplete data,
or when a template inserts the wrong slides. Those cases have not been seeded as defects, so they are
expectations and not proven results.

## Why each important check is there

| Check                                            | Reason                                                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Status shows "Unsaved changes" before saving     | Proves that the later "All changes saved" is a real change of state and not the starting text.                 |
| The save request contains the edited data        | Separates "the browser sent the wrong data" from "the server lost it", so a failure points to the right place. |
| The save response is 200                         | Shows that the server accepted the save. It is not treated as proof of storage.                                |
| Reopening happens in a second browser context    | A new context has no memory, cookies or storage from the first. What it shows can only come from the server.   |
| Titles of all slides, in order                   | Catches lost, duplicated and swapped slides, including those that were not edited.                             |
| Content of an untouched slide                    | Saving one slide must not damage another.                                                                      |
| Title, content, layout, alignment and theme      | These are the things the user changed. Alignment is read from the rendered page.                               |
| Content is editable, then edited and saved again | A deck can look right and still be locked. The second save also catches wrong version handling.                |
| All of these checks again after the second save  | Makes sure that the second save is stored too and overwrites nothing else.                                     |

## Design choices

- **Plain locators, one file.** The other tests use page objects. This one does not, so that a
  reviewer can read the whole scenario without opening anything else.
- **Role and label locators.** They match what a user perceives, survive changes to markup and CSS,
  and fail when a control loses its accessible name.
- **Soft checks for the slide.** `expect.soft` records a failure and carries on. If layout, alignment and
  theme are all lost, one run reports all three.
- **No fixed waits.** Every wait is for a condition. The response listener is registered before the
  click, so a fast response cannot be missed.
- **Private data.** The `workspace` fixture creates an empty workspace for this test and deletes it
  afterwards, also when the test fails. Tests can therefore run in parallel.

## Assumptions

- Saving is explicit. A product with autosave needs a different trigger, not a different oracle.
- The server is the source of truth. If the product keeps an offline copy, that needs its own test.
- One person edits at a time. Conflicts are covered separately in `save-failures.spec.ts`.

## Limitations

- It proves that data survives leaving the browser. It does not restart the server, so it would not
  notice data that is held only in the server's memory.
- It checks one template, one layout and one theme. Other combinations are covered by smaller tests.
- It runs against a demonstration web application. It is not evidence about Microsoft PowerPoint.

## Extending it to a real Office add-in

The question stays the same: is the work still there, correct and editable after reopening? The way
to answer it changes. None of the following has been done in this repository.

1. **Add-in logic.** Keep calls to Office.js behind a small interface and test the logic without
   PowerPoint. Use this level for most cases, because it is fast and stable.
2. **PowerPoint on the web.** Playwright can drive the browser, with the add-in running inside an
   iframe. This needs a dedicated Microsoft 365 test tenant and a sideloaded add-in.
3. **The saved file.** Download the `.pptx`, open it as an Open XML package, and compare slide
   count, text, layout and theme. This replaces "ask the server" as the independent check.
4. **PowerPoint for Windows and Mac.** Run a short list of critical scenarios on the real
   applications, by hand at first: insert, edit, save, close, reopen, edit again. The two
   applications embed different web views and can support different Office.js features, so a pass on
   one is not evidence for the other.
