import { expect, test } from '../../framework/fixtures/test.ts';

const presentationsApi = '**/api/workspaces/*/presentations';

test('an empty workspace explains how to start', async ({ dashboard, page }) => {
  await dashboard.goto();

  await expect(page.getByRole('heading', { name: 'No presentations yet' })).toBeVisible();
  await expect(dashboard.presentations).toHaveCount(0);
});

test('a loading message is shown until the list arrives', async ({
  dashboard,
  page,
  workspace,
}) => {
  await workspace.api.seed({ name: 'Harborline rollout' });
  // Hold the real response until the test releases it, instead of guessing at a delay.
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  await page.route(presentationsApi, async (route) => {
    await released;
    await route.continue();
  });

  await dashboard.goto();
  await expect(page.getByRole('status', { name: 'Loading' })).toBeVisible();
  release();

  await expect(dashboard.presentation('Harborline rollout')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading' })).toBeHidden();
});

test('a failed list request is reported, and "Try again" recovers', async ({
  dashboard,
  page,
  workspace,
}) => {
  await workspace.api.seed({ name: 'Harborline rollout' });
  await page.route(presentationsApi, (route) => route.fulfill({ status: 500, body: '' }));

  await dashboard.goto();
  await expect(page.getByRole('alert')).toContainText('Presentations could not be loaded');
  // An outage must never look like an empty workspace.
  await expect(page.getByRole('heading', { name: 'No presentations yet' })).toBeHidden();

  await page.unroute(presentationsApi);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(dashboard.presentation('Harborline rollout')).toBeVisible();
});

test('deleting a presentation needs confirmation and removes only that one', async ({
  dashboard,
  page,
  workspace,
}) => {
  const doomed = await workspace.api.seed({ name: 'Old draft' });
  await workspace.api.seed({ name: 'Current plan' });
  const confirmation = page.getByRole('dialog', { name: 'Delete presentation?' });
  await dashboard.goto();

  await page.getByRole('button', { name: 'Delete Old draft' }).click();
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(dashboard.presentation('Old draft')).toBeVisible();

  await page.getByRole('button', { name: 'Delete Old draft' }).click();
  await confirmation.getByRole('button', { name: 'Delete presentation' }).click();
  // Wait for the new list first: while it loads, nothing is listed and "hidden" proves nothing.
  await expect(dashboard.presentation('Current plan')).toBeVisible();
  await expect(dashboard.presentations).toHaveCount(1);
  expect((await workspace.api.get(doomed.id)).status()).toBe(404);
});

test('a renamed presentation is listed under its new name only', async ({
  dashboard,
  editor,
  workspace,
}) => {
  const { id } = await workspace.api.seed({ name: 'Working title' });
  await editor.goto(id);

  await editor.name.fill('Harborline rollout');
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');
  await editor.closeButton.click();

  await expect(dashboard.presentation('Harborline rollout')).toBeVisible();
  await expect(dashboard.presentation('Working title')).toBeHidden();
});

test('a blank presentation name is rejected and the saved name is kept', async ({
  editor,
  workspace,
}) => {
  const { id } = await workspace.api.seed({ name: 'Harborline rollout' });
  await editor.goto(id);

  await editor.name.fill('   ');
  await editor.saveButton.click();

  await expect(editor.errorMessage).toContainText('Presentation name is required');
  await expect(editor.saveStatus).toHaveText('Not saved');
  expect(await (await workspace.api.get(id)).json()).toMatchObject({ name: 'Harborline rollout' });
});
