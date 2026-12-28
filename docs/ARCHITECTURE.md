# Architecture

```text
app/                    The product under test: "Deckwright", a small presentation editor
  client/               Browser client: plain JavaScript modules, type-checked, no build step
  server/               Node.js HTTP server and file storage, no runtime dependencies
  shared/contracts.ts   Types shared by client, server and tests
framework/              Test code that is not a test
  fixtures/             Playwright fixtures and data builders
  pages/                Page objects for the dashboard and the editor
  api/                  HTTP client for test setup and API tests
  ai-quality/           Evaluator for AI-generated decks
fixtures/ai-responses/  Synthetic AI replies
tests/                  e2e, api, accessibility, ai-quality
defect-detection/       Runs tests against a deliberately broken product
```

The application exists only to give the tests something realistic to work on. Its storage is one JSON
file per presentation. That is enough to make saving, reopening, version conflicts and concurrent
writes real instead of simulated.

## Decisions worth knowing

**One private workspace per test.** The address `/w/<workspace>` selects a separate storage folder.
The `workspace` fixture creates a random one, and deletes it when the test ends, passed or failed.
Tests share a server and never share data, so they can run in parallel and in any order.

**Defects are seeded in the product, not mocked in the browser.** To show that a test notices lost
data, the server really has to lose it. The switch is a request to `/api/test-support/...`. That
address exists only when the server is started with `DECKWRIGHT_TEST_SUPPORT=1`, and it affects one
workspace.

**Network interception only for what the backend cannot produce.** `page.route` is used to hold a
response (loading states, typing during a save), to return an HTTP 500, and to alter a response into an
invalid shape.
Everything else uses the real server.

**Page objects hold locators and common actions, not assertions.** Assertions stay in the tests,
where the reader looks for them. The flagship test uses no page objects at all, so that it can be
read on its own.

**API client returns raw responses.** Each test checks the status it expects. Only `seed()` hides
the response and throws, because a failed precondition is not a finding.

**Retries never hide instability.** Locally there are none. In CI one retry collects extra
diagnostics, and `failOnFlakyTests` still fails the run.

**The evaluator does not reuse the product's validation.** The server has its own, much simpler check
of generated slides. If the tests used the same code, they would share its mistakes.

**A damaged file is reported, not hidden.** If a stored file cannot be read, the list request fails with an
error. Leaving out that one presentation would look as if it had been deleted.

## Why TypeScript 6

TypeScript 7 is available, but typescript-eslint 8.77 supports versions below 6.1. Type-aware lint
rules catch a forgotten `await`, which is the most common way for a Playwright test to pass without
checking anything. That is worth more here than the newest compiler.
