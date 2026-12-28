import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

test('unreadable presentation data is reported instead of opening as an empty deck', async ({
  dashboard,
  editor,
  page,
  workspace,
}) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals'),
  });
  // The backend never produces this shape, so the response is altered on its way to the browser.
  await page.route(`**/presentations/${id}`, async (route) => {
    const response = await route.fetch();
    const presentation = (await response.json()) as object;
    await route.fulfill({ response, json: { ...presentation, slides: null } });
  });

  await editor.goto(id);

  // An empty editor would be dangerous here: one click on Save would erase the real slides.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'This presentation could not be opened',
  );
  await expect(editor.saveButton).toBeHidden();

  await page.getByRole('button', { name: 'Back to presentations' }).click();
  await expect(dashboard.presentation('Harborline rollout')).toContainText('1 slide');
});
