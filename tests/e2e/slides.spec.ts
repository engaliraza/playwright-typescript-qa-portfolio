import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

test('a duplicated slide is an independent copy', async ({ editor, workspace }) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals', 'Risks'),
  });
  await editor.goto(id);

  await editor.slide(1).click();
  await editor.button('Duplicate slide').click();
  await expect(editor.content).toHaveValue('Content for Goals');
  await editor.title.fill('Goals for phase two');
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');

  await editor.goto(id);
  await expect.poll(() => editor.slideTitles()).toEqual(['Goals', 'Goals for phase two', 'Risks']);
});

test('deleting a slide removes that slide and keeps the others in order', async ({
  editor,
  workspace,
}) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals', 'Risks', 'Budget'),
  });
  await editor.goto(id);

  await editor.slide(2).click();
  await editor.button('Delete slide').click();
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');

  await editor.goto(id);
  await expect.poll(() => editor.slideTitles()).toEqual(['Goals', 'Budget']);
});

test('a new slide order survives a reload', async ({ editor, workspace }) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals', 'Risks', 'Budget'),
  });
  await editor.goto(id);

  await editor.slide(3).click();
  await editor.button('Move up').click();
  await editor.button('Move up').click();
  await expect(editor.button('Move up')).toBeDisabled();
  await editor.saveButton.click();
  await expect(editor.saveStatus).toHaveText('All changes saved');

  await editor.goto(id);
  await expect.poll(() => editor.slideTitles()).toEqual(['Budget', 'Goals', 'Risks']);
});

test('deleting the last slide leads to the empty state, and a slide can be added again', async ({
  editor,
  page,
  workspace,
}) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals'),
  });
  await editor.goto(id);

  await editor.button('Delete slide').click();
  await expect(
    page.getByRole('heading', { name: 'This presentation has no slides' }),
  ).toBeVisible();

  await editor.button('Add slide').click();
  await expect(editor.slides).toHaveCount(1);
  await expect(editor.title).toHaveValue('');
});
