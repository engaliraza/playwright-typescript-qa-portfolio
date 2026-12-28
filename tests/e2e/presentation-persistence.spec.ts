import { expect, test } from '../../framework/fixtures/test.ts';

/**
 * FLAGSHIP TEST
 *
 * Risk: a user edits a presentation, sees "saved", and later finds their work missing, out of
 * date, stripped of its formatting, or locked.
 *
 * The test does not trust the success message. It reopens the presentation in a second browser
 * context, which shares no memory, cookies or storage with the first. Whatever it finds there can
 * only have come from the server.
 *
 * The steps use plain Playwright locators so the whole scenario can be read in this one file. The
 * `workspace` fixture provides an empty, private workspace and deletes it afterwards, even when
 * the test fails.
 */
test(
  'an edited presentation keeps its content, formatting and editability after reopening',
  {
    tag: '@smoke',
  },
  async ({ page, browser, workspace }) => {
    const name = 'Harborline pilot review';
    const title = 'Pilot results: 14 sites live';
    const content = 'Setup time fell from 9 days to 4\nAll 14 sites completed training';
    const secondEdit = 'Decision needed: extend the pilot to the northern region';
    const captions = [
      'Slide 1: The situation',
      'Slide 2: Replace this with one sentence in the customer’s own words.',
      `Slide 3: ${title}`,
    ];

    const slideTitle = page.getByRole('textbox', { name: 'Slide title' });
    const slideContent = page.getByRole('textbox', { name: 'Slide content' });
    const saveStatus = page.getByRole('status', { name: 'Save status' });

    await test.step('Create a presentation and insert a library template', async () => {
      await page.goto(workspace.url);
      await page.getByRole('button', { name: 'New presentation' }).click();
      await page.getByLabel('Presentation name').fill(name);
      await page.getByRole('button', { name: 'Create' }).click();

      await page.getByRole('button', { name: 'Insert from library' }).click();
      await page.getByRole('button', { name: 'Customer story' }).click();
      await page.getByRole('button', { name: 'Insert template' }).click();
      await expect(page.getByRole('button', { name: /^Slide \d+:/ })).toHaveCount(3);
    });

    await test.step('Edit the last slide and change its formatting', async () => {
      await page.getByRole('button', { name: 'Slide 3: The result' }).click();
      await slideTitle.fill(title);
      await slideContent.fill(content);
      await page.getByLabel('Layout').selectOption('Title beside content');
      await page.getByRole('button', { name: 'Align center' }).click();
      await page.getByLabel('Theme').selectOption('Orchard');
      await expect(saveStatus).toHaveText('Unsaved changes');
    });

    await test.step('Save, and check what was sent and how the server answered', async () => {
      const saveResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'PUT' && response.url().includes(workspace.id),
      );
      await page.getByRole('button', { name: 'Save', exact: true }).click();

      const response = await saveResponse;
      expect(response.status()).toBe(200);
      expect(response.request().postDataJSON()).toMatchObject({
        name,
        theme: 'orchard',
        slides: [
          { title: 'The situation' },
          { title: expect.stringMatching(/^Replace this/) },
          { title, body: content, layout: 'split', align: 'center' },
        ],
      });
      await expect(saveStatus).toHaveText('All changes saved');
    });

    await test.step('Close the presentation', async () => {
      await page.getByRole('button', { name: 'Close presentation' }).click();
      await expect(page.getByRole('link', { name })).toBeVisible();
    });

    // From here on, a different browser context: nothing can be carried over from the first one.
    const secondContext = await browser.newContext();
    const reopened = await secondContext.newPage();
    const reopenedTitle = reopened.getByRole('textbox', { name: 'Slide title' });
    const reopenedContent = reopened.getByRole('textbox', { name: 'Slide content' });
    const reopen = async () => {
      await reopened.goto(workspace.url);
      await reopened.getByRole('link', { name }).click();
      await expect(
        reopened.getByRole('button', { name: /^Slide \d+:/ }),
        'all slides are there, once each and in order',
      ).toHaveText(captions);
      await expect(reopenedContent, 'content of a slide that was not edited').toHaveValue(
        'Who the customer is\nWhat was slowing them down',
      );
      await reopened.getByRole('button', { name: /^Slide 3:/ }).click();
    };
    // Soft checks: if several things were lost, one run reports all of them.
    const expectSavedSlide = async (expectedContent: string) => {
      await expect.soft(reopenedTitle, 'saved title').toHaveValue(title);
      await expect.soft(reopenedContent, 'saved content').toHaveValue(expectedContent);
      await expect.soft(reopened.getByLabel('Layout'), 'saved layout').toHaveValue('split');
      await expect.soft(reopenedTitle, 'saved alignment').toHaveCSS('text-align', 'center');
      await expect.soft(reopened.getByLabel('Theme'), 'saved theme').toHaveValue('orchard');
    };

    await test.step('Reopen independently: content and formatting are still there', async () => {
      await reopen();
      await expectSavedSlide(content);
    });

    await test.step('The reopened presentation can still be edited and saved', async () => {
      await expect(reopenedContent, 'reopened content is editable').toBeEditable();
      await reopenedContent.fill(secondEdit);
      await reopened.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(reopened.getByRole('status', { name: 'Save status' })).toHaveText(
        'All changes saved',
      );
    });

    await test.step('Reopen once more: the second edit is stored and nothing else changed', async () => {
      await reopen();
      await expectSavedSlide(secondEdit);
    });

    await secondContext.close();
  },
);
