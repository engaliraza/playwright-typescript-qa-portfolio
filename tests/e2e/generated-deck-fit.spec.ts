import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { SlideContent } from '../../app/shared/contracts.ts';
import { type LayoutCapacity, PILOT_BRIEF } from '../../framework/ai-quality/brief.ts';
import { buildSlide } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

/**
 * The AI-quality checks estimate from the length of the text whether it fits. These tests measure
 * rendered slides in a real browser, to confirm that the estimate errs on the safe side.
 */
for (const name of ['valid-concise', 'valid-narrative', 'valid-results-first']) {
  test(`every slide of the reply "${name}" fits when rendered`, async ({ editor, workspace }) => {
    const file = path.join(import.meta.dirname, `../../fixtures/ai-responses/${name}.json`);
    const reply = JSON.parse(readFileSync(file, 'utf8')) as { slides: SlideContent[] };
    const { id } = await workspace.api.seed({
      name,
      slides: reply.slides.map(({ layout, align, title, body }) =>
        buildSlide({ layout, align, title, body }),
      ),
    });
    await editor.goto(id);

    for (const [index, { title }] of reply.slides.entries()) {
      await editor.slide(index + 1).click();
      await expect(editor.title).toHaveValue(title);
      await expect(editor.fitNote, `slide ${index + 1}`).toBeEmpty();
    }
  });
}

const words = 'Regional planners review the weekly schedule before each site opens '.repeat(20);
const layouts = Object.entries(PILOT_BRIEF.capacity) as [SlideContent['layout'], LayoutCapacity][];

for (const [layout, limit] of layouts) {
  test(`text at the limit of the "${layout}" layout fits, and far more text is reported`, async ({
    editor,
    workspace,
  }) => {
    const title = words.slice(0, limit.title);
    const { id } = await workspace.api.seed({
      name: 'Capacity',
      slides: [
        buildSlide({ layout, title, body: words.slice(0, limit.rows * limit.charactersPerRow) }),
        buildSlide({ layout, title, body: Array(limit.rows).fill('Short line').join('\n') }),
      ],
    });
    await editor.goto(id);

    await expect(editor.layout).toHaveValue(layout);
    await expect(editor.fitNote, 'long lines at the limit').toBeEmpty();
    // Slightly longer text may still fit, because the limits are conservative. Far too much text
    // must be reported, otherwise the check above would prove nothing.
    await editor.content.fill(words);
    await expect(editor.fitNote, 'far beyond the limit').toContainText('does not fit');

    await editor.slide(2).click();
    await expect(editor.content).toHaveValue(/^Short line/);
    await expect(editor.fitNote, 'short lines at the limit').toBeEmpty();
  });
}
