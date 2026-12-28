import type { Page } from '@playwright/test';
import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

/**
 * What happens to a user's work while the server has not answered yet. Each test holds the real
 * response until it has done something in the meantime, so the timing is exact and not guessed.
 */
async function hold(page: Page, method: 'GET' | 'PUT', url: string): Promise<() => void> {
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  await page.route(url, async (route) => {
    if (route.request().method() === method) await released;
    await route.fallback();
  });
  return release;
}

let id: string;
const presentationUrl = () => `**/presentations/${id}`;

test.beforeEach(async ({ dashboard, workspace }) => {
  ({ id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals'),
  }));
  await dashboard.goto();
});

test('text typed while a save is running is not mistaken for saved', async ({
  dashboard,
  editor,
  page,
  workspace,
}) => {
  await dashboard.open('Harborline rollout');
  await editor.title.fill('First edit');
  const release = await hold(page, 'PUT', presentationUrl());
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('Saving…');
  await editor.content.fill('Typed during the save');
  release();

  await expect(editor.notifications).toHaveText('Presentation saved');
  await expect(editor.saveStatus).toHaveText('Unsaved changes');

  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');
  expect(await (await workspace.api.get(id)).json()).toMatchObject({
    slides: [{ title: 'First edit', body: 'Typed during the save' }],
  });
});

test('"Save and close" during a running save stores the latest text before closing', async ({
  dashboard,
  editor,
  page,
  workspace,
}) => {
  await dashboard.open('Harborline rollout');
  await editor.title.fill('First edit');
  const release = await hold(page, 'PUT', presentationUrl());
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('Saving…');
  await editor.content.fill('Typed during the save');
  await editor.closeButton.click();
  await editor
    .dialog('You have unsaved changes')
    .getByRole('button', { name: 'Save and close' })
    .click();
  release();

  await expect(dashboard.heading).toBeVisible();
  expect(await (await workspace.api.get(id)).json()).toMatchObject({
    slides: [{ title: 'First edit', body: 'Typed during the save' }],
  });
});

test('going back while a presentation is loading stays on the dashboard', async ({
  dashboard,
  editor,
  page,
}) => {
  const release = await hold(page, 'GET', presentationUrl());
  await dashboard.open('Harborline rollout');
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveText('Opening presentation…');
  await page.goBack();
  await expect(dashboard.heading).toBeVisible();

  const lateResponse = page.waitForResponse(presentationUrl());
  release();
  await (await lateResponse).finished();
  // Give the page one turn to react to the late response before looking at the result.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));

  await expect(dashboard.heading).toBeVisible();
  await expect(editor.saveButton).toBeHidden();
});

test('going back closes an open dialog', async ({ dashboard, editor, page }) => {
  await dashboard.open('Harborline rollout');
  await editor.button('Insert from library').click();
  await expect(editor.dialog('Template library')).toBeVisible();

  await page.goBack();

  await expect(dashboard.presentation('Harborline rollout')).toBeVisible();
  await expect(editor.dialog('Template library')).toBeHidden();
});
