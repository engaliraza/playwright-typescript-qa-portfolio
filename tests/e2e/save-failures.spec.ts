import type { Presentation } from '../../app/shared/contracts.ts';
import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

const presentationApi = '**/api/workspaces/*/presentations/*';
let seeded: Presentation;

test.beforeEach(async ({ editor, workspace }) => {
  seeded = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals'),
  });
  await editor.goto(seeded.id);
  await editor.title.fill('Revised goals');
});

test(
  'a server error is reported, the edit is kept, and a second attempt saves it',
  {
    tag: '@smoke',
  },
  async ({ editor, page, workspace }) => {
    await page.route(presentationApi, (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({
            status: 500,
            json: { error: { code: 'INTERNAL', message: 'Disk full' } },
          })
        : route.fallback(),
    );
    await editor.saveButton.click();

    await expect(editor.saveStatus).toHaveText('Not saved');
    await expect(editor.errorMessage).toContainText('Your changes were not saved');
    await expect(editor.notifications).not.toContainText('saved');
    await expect(editor.title).toHaveValue('Revised goals');

    await page.unroute(presentationApi);
    await editor.saveButton.click();
    await expect(editor.saveStatus).toHaveText('All changes saved');
    await expect(editor.errorMessage).toBeEmpty();
    expect(await (await workspace.api.get(seeded.id)).json()).toMatchObject({
      slides: [{ title: 'Revised goals' }],
    });
  },
);

test('losing the connection keeps the edit, and saving works once it returns', async ({
  context,
  editor,
  workspace,
}) => {
  await context.setOffline(true);
  await editor.saveButton.click();

  await expect(editor.saveStatus).toHaveText('Not saved');
  await expect(editor.errorMessage).toContainText('The server could not be reached');
  await expect(editor.title).toHaveValue('Revised goals');

  await context.setOffline(false);
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');
  expect(await (await workspace.api.get(seeded.id)).json()).toMatchObject({
    slides: [{ title: 'Revised goals' }],
  });
});

test('a save based on an outdated version does not overwrite newer work', async ({
  editor,
  workspace,
}) => {
  const { id, name, theme, revision } = seeded;
  const colleague = await workspace.api.update(id, {
    name,
    theme,
    revision,
    slides: slidesTitled('Goals agreed with the team'),
  });
  expect(colleague.status()).toBe(200);

  await editor.saveButton.click();

  await expect(editor.errorMessage).toContainText('changed elsewhere');
  await expect(editor.title).toHaveValue('Revised goals');
  expect(await (await workspace.api.get(id)).json()).toMatchObject({
    slides: [{ title: 'Goals agreed with the team' }],
  });
});
