import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

const topic = 'Harborline scheduling pilot';

test.beforeEach(async ({ editor, workspace }) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Existing slide'),
  });
  await editor.goto(id);
});

// The wording differs between variations, so these tests assert what must hold for all of them.
for (const variation of ['variation-1', 'variation-2', 'variation-3'] as const) {
  test(
    `generated slides are complete, fit their layout and can be edited (${variation})`,
    {
      tag: '@smoke',
    },
    async ({ editor, workspace }) => {
      await workspace.setGeneration(variation);
      await editor.button('Generate slides').click();
      const dialog = editor.dialog('Generate slides');
      await dialog.getByLabel('Topic').fill(topic);
      await dialog.getByLabel('Number of slides').selectOption('6');
      await dialog.getByRole('button', { name: 'Generate' }).click();
      await expect(dialog).toBeHidden();

      await expect(editor.slides).toHaveCount(7);
      const [existing, first, ...rest] = await editor.slideTitles();
      expect(existing).toBe('Existing slide');
      expect(first).toBe(topic);
      expect(rest).not.toContain('Untitled');

      for (let position = 2; position <= 7; position++) {
        await editor.slide(position).click();
        await expect(editor.slide(position)).toHaveAttribute('aria-current', 'true');
        await expect(editor.fitNote, `slide ${position} fits`).toBeEmpty();
        await expect(editor.content).toBeEditable();
        await expect(editor.content).not.toHaveValue('');
      }
    },
  );
}

const failures = [
  { scenario: 'timeout', message: 'Generation took too long' },
  { scenario: 'malformed', message: 'could not be read' },
  { scenario: 'partial', message: 'Only part of the presentation was generated' },
] as const;

for (const { scenario, message } of failures) {
  test(
    `a failed generation adds nothing, says why, and can be retried (${scenario})`,
    {
      tag: '@smoke',
    },
    async ({ editor, workspace }) => {
      await workspace.setGeneration(scenario);
      await editor.button('Generate slides').click();
      const dialog = editor.dialog('Generate slides');
      await dialog.getByLabel('Topic').fill(topic);
      await dialog.getByRole('button', { name: 'Generate' }).click();

      await expect(dialog.getByRole('alert')).toContainText(message);
      await expect(editor.slides).toHaveCount(1);
      await expect(editor.notifications).not.toContainText('generated');

      await workspace.setGeneration('variation-1');
      await dialog.getByRole('button', { name: 'Try again' }).click();
      await expect(dialog).toBeHidden();
      await expect(editor.slides).toHaveCount(4);
    },
  );
}
