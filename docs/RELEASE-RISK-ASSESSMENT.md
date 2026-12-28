# When only a third of the test plan fits before the release

A worked example for a fictional presentation product with AI slide generation. The full plan takes
30 hours and 10 are available. The estimates are illustrative.

## Order the work by risk, not by feature list

Risk is impact (how bad is it for the user?) times likelihood (how much changed, and how complex is
it?), each from 1 to 5.

| Area                                           | Impact | Likelihood | Risk | Full plan | Before release |
| ---------------------------------------------- | -----: | ---------: | ---: | --------: | -------------: |
| Save, close, reopen, also in PowerPoint itself |      5 |          4 |   20 |       3 h |          2.0 h |
| AI generation, including failures              |      4 |          4 |   16 |       4 h |          1.5 h |
| Opening files from the previous version        |      5 |          3 |   15 |       3 h |          1.0 h |
| Interrupted and failed saves                   |      5 |          3 |   15 |       2 h |          1.0 h |
| Critical path on each supported platform       |      4 |          3 |   12 |       4 h |          1.5 h |
| Editing and formatting                         |      4 |          3 |   12 |       3 h |          1.0 h |
| Keyboard use and accessibility                 |      3 |          3 |    9 |       2 h |              - |
| Reordering, duplicating and deleting slides    |      3 |          2 |    6 |       2 h |          0.5 h |
| Every template in the library                  |      3 |          2 |    6 |       2 h |              - |
| Visual details in rarely used themes           |      2 |          2 |    4 |       1 h |              - |
| Investigating, retesting fixes, reporting      |        |            |      |       4 h |          1.5 h |
| **Total**                                      |        |            |      |  **30 h** |       **10 h** |

Three choices are worth explaining:

- **Breadth first inside each area.** The first hour usually finds more than the third. That is why
  even the highest risk does not get its full time.
- **Time for fixes is part of the plan.** A plan that spends all ten hours on finding defects has no
  time left to confirm that they are fixed.
- **Slide operations come before accessibility,** although their score is lower, because they can
  destroy content. Postponing the manual accessibility checks is only acceptable if the automated scan
  is green and no legal or contractual commitment depends on them.

## Order of execution

1. Automated smoke suite, a few minutes. If saving and reopening is broken, stop and report.
2. Save, close and reopen on every supported platform. The saved file must open in PowerPoint without
   a repair message.
3. Interrupted saves, and files from the previous version.
4. AI generation: a normal case, a timeout, a partial answer, and insertion into an existing deck.
5. The remaining areas in the order of the table.

## What stops the release

- Any loss or silent corruption of user content.
- A success message for something that failed.
- A critical path that does not work on a supported platform.

A cosmetic defect, or one with a simple workaround, is documented and does not stop the release.

## What the decision maker is told

Testing informs the decision. The product owner makes it. The summary therefore names what is
**not** known as clearly as what is:

> Saving and reopening were tested on every supported platform. Interrupted saves, files from the
> previous version and AI failures were tested on one platform, main cases only. Editing and slide
> operations had a short check. There are no open critical defects.
>
> **Not tested:** the full template library, rarely used themes and manual accessibility checks. The
> most likely problem is a layout fault in an untested template. It would be visible and would not
> affect stored data.
>
> We suggest finishing these tests within two days of the release, watching both the save error rate
> and user reports of missing content, and keeping AI generation behind a switch so that it can be
> turned off without a new release.
