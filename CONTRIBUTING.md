# Contributing

```bash
npm ci
npx playwright install chromium firefox webkit
npm run check          # types, lint, formatting
npm test               # all projects
npm run test:defects   # do the tests still detect the seeded defects?
```

## Rules for tests

- Describe the behaviour in the title, and check exactly that behaviour.
- Get data from the `workspace` fixture. Never rely on another test or on existing data.
- Find elements by role, label or text. CSS and XPath locators are rejected by the linter.
- Wait for a condition, never for a period of time.
- To check that something was saved, read it back from the server.
- See the test fail once before you trust it. For a critical risk, add a seeded defect to
  `defect-detection/scenarios.ts`.

## Troubleshooting

- **Firefox or WebKit stops with "spawn UNKNOWN" or "missing dependencies" on Windows 11.** Smart App
  Control blocks Playwright's unsigned browser builds. Use CI or another machine for these two.
- **Use an installed browser.** Set `CHROMIUM_CHANNEL` to `msedge` or `chrome` and run
  `npm run test:chromium`.
- **macOS.** The suite has not been run there. WebKit on macOS skips buttons when Tab is pressed, unless
  the system setting for keyboard navigation is on, so keyboard tests may fail in WebKit.
- **Port 4320 is in use.** Set `E2E_PORT` to another port.

Do not add real names, customer data or credentials, not even in screenshots.
