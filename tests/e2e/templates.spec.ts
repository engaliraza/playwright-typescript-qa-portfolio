import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

test('the preview shows the selected template, and cancelling inserts nothing', async ({
  editor,
  workspace,
}) => {
  const { id } = await workspace.api.seed({ name: 'Harborline rollout' });
  await editor.goto(id);
  await editor.button('Insert from library').click();
  const library = editor.dialog('Template library');

  await library.getByRole('button', { name: 'Project kickoff' }).click();
  const preview = library.getByRole('region', { name: 'Preview of Project kickoff' });
  await expect(preview.getByRole('listitem')).toHaveCount(3);
  await expect(preview.getByRole('listitem').nth(1)).toContainText('Goal and scope');

  await library.getByRole('button', { name: 'Cancel' }).click();
  await expect(library).toBeHidden();
  await expect(editor.slides).toHaveCount(0);
  await expect(editor.saveStatus).toHaveText('All changes saved');
});

test('a template is inserted after the selected slide', async ({ editor, workspace }) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Opening', 'Closing'),
  });
  await editor.goto(id);

  await editor.slide(1).click();
  await editor.insertTemplate('Project kickoff');

  await expect
    .poll(() => editor.slideTitles())
    .toEqual(['Opening', 'Project kickoff', 'Goal and scope', 'First two weeks', 'Closing']);
});
