import type { Page } from '@playwright/test';
import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

/** Presses Tab until the named control has focus, as a keyboard user would. */
async function tabTo(
  page: Page,
  role: 'button' | 'textbox',
  name: string,
  key: 'Tab' | 'Shift+Tab' = 'Tab',
): Promise<void> {
  const target = page.getByRole(role, { name, exact: true });
  for (let presses = 0; presses < 30; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`"${name}" could not be reached with ${key}.`);
}

test('a presentation can be created, edited, saved and closed without a mouse', async ({
  dashboard,
  editor,
  page,
  workspace,
}) => {
  await dashboard.goto();
  await tabTo(page, 'button', 'New presentation');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Presentation name')).toBeFocused();
  await page.keyboard.type('Keyboard deck');
  await page.keyboard.press('Enter');

  await expect(
    page.getByRole('heading', { name: 'This presentation has no slides' }),
  ).toBeVisible();
  await tabTo(page, 'button', 'Add slide');
  await page.keyboard.press('Enter');
  await expect(editor.slide(1), 'focus moves to the new slide').toBeFocused();

  await tabTo(page, 'textbox', 'Slide title');
  await page.keyboard.type('Written with the keyboard');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(editor.saveStatus).toHaveText('All changes saved');

  await tabTo(page, 'button', 'Close presentation', 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(dashboard.presentation('Keyboard deck')).toContainText('1 slide');
  const [saved] = (await (await workspace.api.list()).json()) as { id: string }[];
  expect(await (await workspace.api.get(saved?.id ?? '')).json()).toMatchObject({
    slides: [{ title: 'Written with the keyboard' }],
  });
});

test('slides can be selected and reordered with the arrow keys', async ({
  editor,
  page,
  workspace,
}) => {
  const { id } = await workspace.api.seed({
    name: 'Harborline rollout',
    slides: slidesTitled('Goals', 'Risks', 'Budget'),
  });
  await editor.goto(id);
  await editor.slide(1).focus();

  await page.keyboard.press('ArrowDown');
  await expect(editor.slide(2)).toBeFocused();
  await expect(editor.slide(2)).toHaveAttribute('aria-current', 'true');

  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => editor.slideTitles()).toEqual(['Goals', 'Budget', 'Risks']);
  await expect(editor.slide(3), 'focus follows the moved slide').toBeFocused();
  await expect(editor.notifications).toHaveText('Slide moved to position 3 of 3');
});

test('a dialog keeps focus inside, closes with Escape, and returns focus to its opener', async ({
  editor,
  page,
  workspace,
}) => {
  const { id } = await workspace.api.seed({ name: 'Harborline rollout' });
  await editor.goto(id);
  const opener = editor.button('Insert from library');
  await opener.focus();
  await page.keyboard.press('Enter');
  const library = editor.dialog('Template library');
  await expect(library.getByRole('button', { name: 'Quarterly review' })).toBeFocused();

  // More presses than the dialog has controls, so focus has to wrap at least once.
  for (let presses = 0; presses < 8; presses++) {
    await page.keyboard.press('Tab');
    const focusIsBehindDialog = await page.evaluate(() => {
      const focused = document.activeElement;
      return focused !== null && focused !== document.body && !focused.closest('dialog');
    });
    expect(focusIsBehindDialog, `after ${presses + 1} presses of Tab`).toBe(false);
  }

  await page.keyboard.press('Escape');
  await expect(library).toBeHidden();
  await expect(opener).toBeFocused();
});
