import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

/**
 * Fails with a readable list of WCAG 2.2 A/AA violations. Passing means that no automatically
 * detectable problem was found in this state. It does not prove full conformance.
 */
async function expectNoViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = violations.flatMap(({ id, help, nodes }) =>
    nodes.map((node) => `${id}: ${help} -> ${node.target.join(' ')}`),
  );
  expect(summary).toEqual([]);
}

test.describe('dashboard', () => {
  test('empty', async ({ dashboard, page }) => {
    await dashboard.goto();
    await expect(page.getByRole('heading', { name: 'No presentations yet' })).toBeVisible();
    await expectNoViolations(page);
  });

  test('with presentations', async ({ dashboard, page, workspace }) => {
    await workspace.api.seed({ name: 'Harborline rollout', theme: 'orchard' });
    await dashboard.goto();
    await expect(dashboard.presentation('Harborline rollout')).toBeVisible();
    await expectNoViolations(page);
  });

  test('new presentation dialog', async ({ dashboard, page }) => {
    await dashboard.goto();
    await dashboard.newPresentation.click();
    await expect(page.getByRole('dialog', { name: 'New presentation' })).toBeVisible();
    await expectNoViolations(page);
  });

  test('delete dialog', async ({ dashboard, page, workspace }) => {
    await workspace.api.seed({ name: 'Harborline rollout' });
    await dashboard.goto();
    await page.getByRole('button', { name: 'Delete Harborline rollout' }).click();
    await expect(page.getByRole('dialog', { name: 'Delete presentation?' })).toBeVisible();
    await expectNoViolations(page);
  });
});

test.describe('editor', () => {
  // Each theme has its own colours, so slide contrast has to be checked in all of them.
  for (const theme of ['harbor', 'graphite', 'orchard'] as const) {
    test(`${theme} theme`, async ({ editor, page, workspace }) => {
      const slides = slidesTitled('Goals', 'Risks');
      const { id } = await workspace.api.seed({ name: 'Harborline rollout', theme, slides });
      await editor.goto(id);
      await expect(editor.title).toHaveValue('Goals');
      await expectNoViolations(page);
    });
  }

  test.describe('with something open or wrong', () => {
    test.beforeEach(async ({ editor, workspace }) => {
      const { id } = await workspace.api.seed({
        name: 'Harborline rollout',
        slides: slidesTitled('Goals'),
      });
      await editor.goto(id);
    });

    test('template library', async ({ editor, page }) => {
      await editor.button('Insert from library').click();
      await expect(editor.dialog('Template library').getByRole('listitem')).not.toHaveCount(0);
      await expectNoViolations(page);
    });

    test('generate dialog', async ({ editor, page }) => {
      await editor.button('Generate slides').click();
      await expect(editor.dialog('Generate slides')).toBeVisible();
      await expectNoViolations(page);
    });

    test('save error', async ({ editor, page }) => {
      await editor.name.fill(' ');
      await editor.saveButton.click();
      await expect(editor.errorMessage).toContainText('not saved');
      await expectNoViolations(page);
    });

    test('unsaved changes dialog', async ({ editor, page }) => {
      await editor.title.fill('Revised goals');
      await editor.closeButton.click();
      await expect(editor.dialog('You have unsaved changes')).toBeVisible();
      await expectNoViolations(page);
    });
  });
});
