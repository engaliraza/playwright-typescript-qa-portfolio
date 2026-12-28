# Presentation editor test automation

[![CI](https://github.com/engaliraza/playwright-typescript-qa-portfolio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/engaliraza/playwright-typescript-qa-portfolio/actions/workflows/ci.yml)

Playwright and TypeScript tests for a small demo presentation editor, with proof that the tests
notice when the product is broken. The editor was built for this project. It is not PowerPoint, and
no AI service is called.

The question behind it: **a user saves a presentation, closes it and opens it again. Is everything
still there, and can it still be edited?**

![The editor with a slide list on the left and the selected slide on the right](docs/images/editor.png)

## Start here

**[`presentation-persistence.spec.ts`](tests/e2e/presentation-persistence.spec.ts)** is the flagship
test. It creates a presentation, inserts a template, edits and formats a slide, saves, and reopens the
work in a second, independent browser context. It can be read from top to bottom without opening
another file.

| Question                                                | Answer                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| What does it protect, and what makes it fail?           | [The flagship test explained](docs/FLAGSHIP-TEST.md)          |
| How do you judge a test, also one written by an AI?     | [Do the tests detect real defects?](docs/DEFECT-DETECTION.md) |
| How do you test AI output that is different every time? | [Testing AI-generated content](docs/AI-VALIDATION.md)         |
| What comes first when only a third of the plan fits?    | [A worked risk assessment](docs/RELEASE-RISK-ASSESSMENT.md)   |

Run it with Node.js 22.18 or newer (24 recommended):

```bash
npm ci
npx playwright install chromium
npm run test:flagship
```

## Do the tests really catch defects?

`npm run test:defects` compares two tests for the same requirement. One checks the success message, the
other reopens the presentation:

```text
healthy product        weak test: passes   robust test: passes
save stores nothing    weak test: passes   robust test: FAILS
```

The weak test misses the lost data. The command then switches on ten defects, one at a time, and runs
the matching tests from the normal suite in eleven scenarios. It succeeds only if every test passes
without the defect and fails with the expected symptom when the defect is on. These deliberate failures
have their own configuration and never mix with the normal results.

## What is tested

| Suite                 | Tests | Focus                                                                                        |
| --------------------- | ----: | -------------------------------------------------------------------------------------------- |
| `tests/e2e`           |    45 | Persistence, slides, templates, formatting, unsaved edits, failed and slow saves, generation |
| `tests/accessibility` |    14 | Keyboard-only use, focus in dialogs, automated WCAG 2.2 A/AA scan                            |
| `tests/api`           |    26 | Create, read, update, delete, invalid input, version conflicts, simultaneous updates         |
| `tests/ai-quality`    |    34 | Checks for variable AI output, including wrong decks that the checks cannot recognise        |

### What has actually been run

| Where                        | What                                       | Result                                                                   |
| ---------------------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| Ubuntu Linux, GitHub Actions | Chromium                                   | 59 of 59 passed, and 10 of 10 smoke tests in a narrow window             |
| Ubuntu Linux, GitHub Actions | Firefox                                    | 59 of 59 passed                                                          |
| Ubuntu Linux, GitHub Actions | WebKit                                     | 58 of 59 passed, 1 skipped ([reason](docs/TEST-STRATEGY.md#not-covered)) |
| Ubuntu Linux, GitHub Actions | API and AI-quality checks (no browser)     | 60 of 60 passed                                                          |
| Ubuntu Linux, GitHub Actions | Defect detection                           | 11 of 11 scenarios detected                                              |
| Windows 11                   | Chromium, and the installed Microsoft Edge | 59 of 59 passed in each                                                  |

WebKit is the engine behind Safari, but this is not a test in Safari. Every push runs all of this again:
[latest runs](https://github.com/engaliraza/playwright-typescript-qa-portfolio/actions/workflows/ci.yml).

## Commands

| Command                                          | Runs                                            |
| ------------------------------------------------ | ----------------------------------------------- |
| `npm run app`                                    | The demo application at <http://127.0.0.1:4310> |
| `npm run test:smoke`                             | The critical journeys, in Chromium              |
| `npm test`                                       | Everything, in Chromium, Firefox and WebKit     |
| `npm run test:chromium` / `:firefox` / `:webkit` | One browser                                     |
| `npm run test:api` / `test:ai` / `test:a11y`     | One area                                        |
| `npm run test:defects`                           | Checks that the tests detect seeded defects     |
| `npm run report`                                 | Opens the last HTML report                      |
| `npm run check`                                  | Type checking, linting and formatting           |

`npm test` needs all browsers: `npx playwright install`.

## How it is built

- **Tests:** Playwright, strict TypeScript, axe-core, ESLint with type-aware rules, Prettier.
- **Demo application:** "Deckwright", a Node.js server with file storage and a browser client, without
  runtime dependencies.
- **Isolation:** every browser and API test gets its own empty workspace, which is deleted afterwards.
  Tests run in parallel and in any order.
- **Diagnostics:** a failed test leaves a trace, a screenshot and an HTML report.
- **CI:** GitHub Actions with read-only permissions and no secrets.

![The template library with a preview of the selected template](docs/images/template-library.png)

More detail: [architecture](docs/ARCHITECTURE.md), [test strategy and coverage](docs/TEST-STRATEGY.md),
[security](SECURITY.md), [contributing and troubleshooting](CONTRIBUTING.md).

## Important limits

- This is a demonstration by Ali Raza, built in December 2026 with AI assistance. It is not client work.
  All names and figures are fictional.
- The application imitates typical presentation-editor workflows in a browser. It does **not** show
  compatibility with Microsoft PowerPoint, Office.js, or PowerPoint for Windows or Mac.
- AI generation is simulated, so nothing here says how well a real model performs.
- An automated accessibility scan finds only some of the possible problems.
- The seeded defects were chosen by the author of the tests. Detecting all of them does not mean that
  every defect would be detected.

## License

[MIT](LICENSE)
