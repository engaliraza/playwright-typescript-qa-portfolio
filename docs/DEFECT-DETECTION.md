# Do the tests detect real defects?

A passing test is only useful if it would fail when the product is broken. This repository checks
that by breaking the product on purpose:

```bash
npm run test:defects
```

The script runs every selected test twice: against the healthy product, where it has to pass, and with
one defect switched on, where it has to fail. The failure must also show the **expected symptom**, for
example a fourth slide, or the text of the previous version. A test that is broken anyway, or that fails
because of an unrelated timeout, does not count as a detection.

## A weak test and a robust test

[`weak-vs-robust.spec.ts`](../defect-detection/weak-vs-robust.spec.ts) contains two tests for the
same requirement, "an edited slide title is saved". The steps are the same. Only the final check
differs:

- The **weak** test checks that the product says "Presentation saved".
- The **robust** test reopens the presentation and checks that the title is there.

Observed result:

```text
healthy product        weak test: passes   robust test: passes
save stores nothing    weak test: passes   robust test: FAILS

  What the robust test reported:
    Error: the saved slide exists after reopening
    expect(locator).toHaveCount(expected) failed
    Locator:  getByRole('navigation', { name: 'Slides' }).getByRole('listitem')
    Expected: 1
    Received: 0
```

The weak test is not wrong. It is just an answer to a different question: "is the message shown?"

## Results for all defect scenarios

These tests come from the normal suite and run unmodified.

| Risk for the user                                          | Seeded defect              | Detected by                        |
| ---------------------------------------------------------- | -------------------------- | ---------------------------------- |
| Save reports success but nothing is stored                 | `save-not-persisted`       | `presentation-persistence.spec.ts` |
| A later edit is saved, but the previous version comes back | `stale-read`               | `presentation-persistence.spec.ts` |
| Formatting disappears after reopening                      | `formatting-dropped`       | `presentation-persistence.spec.ts` |
| Text can no longer be edited after reopening               | `text-locked-on-reopen`    | `presentation-persistence.spec.ts` |
| Saving creates a duplicate slide                           | `duplicate-slide-on-save`  | `presentation-persistence.spec.ts` |
| A failed save is reported as successful                    | `save-errors-swallowed`    | `save-failures.spec.ts`            |
| Work saved while offline is silently lost                  | `save-errors-swallowed`    | `save-failures.spec.ts`            |
| Invalid data opens as an empty presentation                | `invalid-data-accepted`    | `invalid-data.spec.ts`             |
| Text typed while a save is running is lost                 | `typing-during-save-lost`  | `slow-responses.spec.ts`           |
| Failed generation is reported as successful                | `generation-false-success` | `generation.spec.ts`               |
| Unsaved changes are discarded without asking               | `unsaved-guard-disabled`   | `unsaved-changes.spec.ts`          |

All eleven scenarios, built on ten defects, are detected. That means that these eleven are covered. It is
not a detection rate for unknown defects: the same author chose the defects and wrote the tests.

## How it stays separate from the normal suite

- Defects live in the test-support part of the demo server. They work only when the server is
  started with `DECKWRIGHT_TEST_SUPPORT=1`, and only for the workspace that asked for them.
- The suite has its own configuration and its own results folder, `defect-results/`.
- In CI it is a separate job. Expected failures cannot break the main test jobs, and an undetected
  defect cannot be overlooked, because the script then exits with an error.

## Reviewing a test you did not write

The same thinking applies to a test from a colleague or from an AI assistant. AI-generated tests are
often tidy and pass at once, which makes it easy to miss that they prove little. Questions to ask, in
this order:

1. **Can it fail?** Break the product, or invert the expected value. If the test stays green, stop.
2. **What does it compare with?** A success message, or the value the test has just typed and never
   reloaded, only shows that the page repeats what it was told.
3. **Does the assertion match the title?** "Saves the presentation" needs a check of the saved data.
4. **Is the subject under test mocked away?** A test that replaces the save response cannot tell
   whether saving works.
5. **Is every `await` in place?** A missing one lets a failed check go unnoticed. The lint rules in
   this repository reject it.
6. **Does it depend on luck?** Fixed waits, shared data, test order, CSS paths and generous retries
   all hide problems until the least convenient moment.
7. **Do the locators and functions exist?** AI assistants sometimes invent both.

## Example defect report

**This is a simulated defect.** It was produced by the seeded defect `save-not-persisted`. The
assertion output comes from the robust test, and the request details were read from its trace.

> **Edited slides are lost although the product confirms the save**
>
> **Severity:** Critical. Permanent loss of user data, no warning, no workaround.
>
> **Environment:** Deckwright demo 1.0.0, Chromium (Playwright 1.66.1), Windows 11
>
> **Preconditions:** An empty workspace. The server runs with the defect `save-not-persisted`.
>
> **Steps to reproduce**
>
> 1. Create a presentation named "Harborline pilot review".
> 2. Add a slide and enter the title "Pilot results".
> 3. Select **Save** and wait for the confirmation.
> 4. Reload the page.
>
> **Expected:** The presentation contains one slide titled "Pilot results".
>
> **Actual:** The presentation has no slides. Before the reload, the product showed "Presentation
> saved" and "All changes saved".
>
> **Frequency:** Every time.
>
> **Business impact:** Users lose finished work and find out later, when it can no longer be
> recovered. The false confirmation also makes every earlier save questionable.
>
> **Evidence:** The save request contains the slide and is answered with status 200 and revision 2.
> Reading the same presentation afterwards returns revision 1 without slides.
> This places the fault behind the API, not in the editor.
>
> ```text
> Error: the saved slide exists after reopening
> expect(locator).toHaveCount(expected) failed
> Locator:  getByRole('navigation', { name: 'Slides' }).getByRole('listitem')
> Expected: 1
> Received: 0
> ```
>
> **Suggested regression test:** `presentation-persistence.spec.ts` already fails on this defect.

## Real defects from building this project

**Found by a test.** The automated accessibility scan failed on the first version of the slide list.
Each thumbnail button was named "Slide 1: Goals" but also displayed the slide's body text, so the
visible label and the accessible name did not match (WCAG 2.5.3, Label in Name). This affects people who
control a computer by voice and say what they see. The slide list was redesigned so that the visible
caption is the button's name, and the scan has passed since.

**Missed by every test, seen in a screenshot.** That redesign introduced a new defect: a long slide title
stretched the slide list until it covered the editor. Every browser test passed, because each element
existed, had the right text and could be clicked. The fix came with a test that measures the position of
the caption.

**Missed by every test, found in a code review.** Three defects in timing and navigation:

- Going back while a presentation was loading replaced the dashboard with an editor that no longer warned
  about unsaved changes.
- "Save and close" did nothing while another save was running.
- An open dialog stayed on the screen after going back, where it could still act on the old page.

[`slow-responses.spec.ts`](../tests/e2e/slow-responses.spec.ts) now covers them, mostly by holding the server's
answer at the critical moment.

The new tests were run against the old code first, to confirm that they fail there. The practical lesson:
a green suite does not replace looking at the product or reading its code.
