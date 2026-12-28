import { expect, test } from '../framework/fixtures/test.ts';

/**
 * Two tests for the same requirement: "an edited slide title is saved".
 *
 * Both pass while the product is healthy. `npm run test:defects` also runs them against a product
 * whose save reports success without storing anything. Only the robust test notices.
 */

test('WEAK: saving shows a success message', async ({ dashboard, editor }) => {
  await dashboard.goto();
  await dashboard.create('Harborline pilot review');
  await editor.button('Add slide').click();
  await editor.title.fill('Pilot results');
  await editor.saveButton.click();

  // This proves that the product *said* it saved. It says nothing about what was stored.
  await expect(editor.notifications).toHaveText('Presentation saved');
  await expect(editor.saveStatus).toHaveText('All changes saved');
});

test('ROBUST: the saved title is there when the presentation is reopened', async ({
  dashboard,
  editor,
  page,
}) => {
  await dashboard.goto();
  await dashboard.create('Harborline pilot review');
  await editor.button('Add slide').click();
  await editor.title.fill('Pilot results');
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');

  // Load the page again, so the title can only come from the server.
  await page.reload();
  await expect(editor.slides, 'the saved slide exists after reopening').toHaveCount(1);
  await expect(editor.title, 'the saved title exists after reopening').toHaveValue('Pilot results');
});
