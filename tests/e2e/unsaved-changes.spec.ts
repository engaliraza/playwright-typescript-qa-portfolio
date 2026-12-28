import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

const prompt = 'You have unsaved changes';
let id: string;

test.beforeEach(async ({ dashboard, editor, workspace }) => {
  ({ id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals'),
  }));
  await dashboard.goto();
  await dashboard.open('Harborline rollout');
  await expect(editor.title).toHaveValue('Goals');
});

test('"Keep editing" leaves the edit in place', async ({ editor }) => {
  await editor.title.fill('Revised goals');
  await editor.closeButton.click();
  await expect(editor.dialog(prompt)).toBeVisible();
  await editor.dialog(prompt).getByRole('button', { name: 'Keep editing' }).click();

  await expect(editor.dialog(prompt)).toBeHidden();
  await expect(editor.title).toHaveValue('Revised goals');
  await expect(editor.saveStatus).toHaveText('Unsaved changes');
});

test(
  '"Save and close" stores the edit before leaving',
  { tag: '@smoke' },
  async ({ dashboard, editor, workspace }) => {
    await editor.title.fill('Revised goals');
    await editor.closeButton.click();
    await expect(editor.dialog(prompt)).toBeVisible();
    await editor.dialog(prompt).getByRole('button', { name: 'Save and close' }).click();

    await expect(dashboard.heading).toBeVisible();
    expect(await (await workspace.api.get(id)).json()).toMatchObject({
      slides: [{ title: 'Revised goals' }],
    });
  },
);

test('"Discard changes" returns to the last saved version', async ({
  dashboard,
  editor,
  workspace,
}) => {
  await editor.title.fill('Revised goals');
  await editor.closeButton.click();
  await expect(editor.dialog(prompt)).toBeVisible();
  await editor.dialog(prompt).getByRole('button', { name: 'Discard changes' }).click();

  await expect(dashboard.heading).toBeVisible();
  expect(await (await workspace.api.get(id)).json()).toMatchObject({
    slides: [{ title: 'Goals' }],
  });
});

test('the browser Back button also asks before discarding an edit', async ({ editor, page }) => {
  const address = page.url();
  await editor.title.fill('Revised goals');
  await page.goBack();

  await expect(editor.dialog(prompt)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor.dialog(prompt)).toBeHidden();
  await expect(page).toHaveURL(address);
  await expect(editor.title).toHaveValue('Revised goals');
});

test('the browser is told to warn before closing the tab only when there are unsaved edits', async ({
  editor,
  page,
}) => {
  const asksForWarning = () =>
    page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  expect(await asksForWarning(), 'without edits').toBe(false);

  await editor.title.fill('Revised goals');
  expect(await asksForWarning(), 'with an unsaved edit').toBe(true);
});

test('closing the tab with an unsaved edit shows the browser warning', async ({
  browserName,
  editor,
  page,
}) => {
  // On Linux, Playwright's WebKit sometimes closes the page without asking. The test above covers
  // WebKit without the dialog. See https://github.com/microsoft/playwright/issues/43681
  test.skip(browserName === 'webkit', 'The dialog is not reliable in this WebKit build.');
  // Browsers only warn after real interaction with the page, so type instead of using fill().
  await editor.title.click();
  await page.keyboard.type(' revised');
  await expect(editor.saveStatus).toHaveText('Unsaved changes');

  const warning = page.waitForEvent('dialog');
  await page.close({ runBeforeUnload: true });
  const dialog = await warning;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await expect(editor.title).toHaveValue(/revised/);
});

test('closing after undoing every edit does not ask', async ({ dashboard, editor }) => {
  await editor.title.fill('Revised goals');
  await expect(editor.saveStatus).toHaveText('Unsaved changes');
  await editor.title.fill('Goals');
  await expect(editor.saveStatus).toHaveText('All changes saved');

  await editor.closeButton.click();
  await expect(dashboard.heading).toBeVisible();
});
