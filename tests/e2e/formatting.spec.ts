import type { Locator } from '@playwright/test';
import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error('The element is not rendered.');
  return bounds;
}

test.beforeEach(async ({ editor, workspace }) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals'),
  });
  await editor.goto(id);
});

test('changing the layout rearranges the slide and keeps its text', async ({ editor }) => {
  // Checks the rendered geometry: a layout that is stored but not drawn is still a defect.
  const stacked = { title: await box(editor.title), content: await box(editor.content) };
  expect(stacked.content.y).toBeGreaterThanOrEqual(stacked.title.y + stacked.title.height);

  await editor.layout.selectOption('Title beside content');

  await expect(editor.layout).toHaveValue('split');
  const split = { title: await box(editor.title), content: await box(editor.content) };
  expect(split.content.x).toBeGreaterThanOrEqual(split.title.x + split.title.width);
  await expect(editor.title).toHaveValue('Goals');
  await expect(editor.content).toHaveValue('Content for Goals');
});

test('changing the theme restyles the slide', async ({ editor }) => {
  await expect(editor.currentSlide).toHaveCSS('background-color', 'rgb(18, 52, 59)');

  await editor.theme.selectOption('Orchard');

  await expect(editor.currentSlide).toHaveCSS('background-color', 'rgb(242, 246, 233)');
  await expect(editor.saveStatus).toHaveText('Unsaved changes');
});

test('text that does not fit the slide is reported until it is shortened', async ({ editor }) => {
  await expect(editor.fitNote).toBeEmpty();

  await editor.content.fill('A line that takes up room on the slide\n'.repeat(20));
  await expect(editor.fitNote).toContainText('does not fit');

  await editor.content.fill('One short line');
  await expect(editor.fitNote).toBeEmpty();
});

test(
  'a long slide title does not push the slide list over the editor',
  {
    tag: '@smoke',
  },
  async ({ editor, page }) => {
    await editor.title.fill(
      'Every regional planner reviews the weekly schedule before opening '.repeat(2),
    );

    // Measures the caption and not its container, whose own box stays narrow when text spills out.
    await expect(editor.slide(1)).toContainText('Every regional planner');
    const caption = await box(editor.slide(1));
    const stage = await box(page.getByRole('region', { name: 'Slide editor' }));
    const isBeside = caption.x + caption.width <= stage.x;
    const isBelow = caption.y >= stage.y + stage.height;
    expect(isBeside || isBelow, 'the caption stays clear of the editor').toBe(true);
  },
);
