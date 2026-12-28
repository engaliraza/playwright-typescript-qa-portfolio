import { slidesTitled, buildSlide } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

const invalidCreates: { problem: string; body: unknown; message: RegExp }[] = [
  { problem: 'a missing name', body: {}, message: /name must be text/ },
  { problem: 'a blank name', body: { name: '   ' }, message: /name is required/ },
  {
    problem: 'a name over 80 characters',
    body: { name: 'x'.repeat(81) },
    message: /80 characters/,
  },
  { problem: 'an unknown theme', body: { name: 'Deck', theme: 'neon' }, message: /Theme must be/ },
  { problem: 'a list instead of an object', body: [], message: /must be an object/ },
];

for (const { problem, body, message } of invalidCreates) {
  test(`create rejects ${problem}`, async ({ request, workspace }) => {
    const response = await request.post(`/api/workspaces/${workspace.id}/presentations`, {
      data: body,
    });

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_INPUT', message: expect.stringMatching(message) },
    });
    expect(await (await workspace.api.list()).json(), 'nothing was stored').toEqual([]);
  });
}

const slide = buildSlide();
const invalidUpdates: { problem: string; change: object; message: RegExp }[] = [
  { problem: 'slides that are not a list', change: { slides: null }, message: /must be a list/ },
  {
    problem: 'an unknown layout',
    change: { slides: [{ ...slide, layout: 'spiral' }] },
    message: /Slide 1 layout must be/,
  },
  {
    problem: 'two slides with the same id',
    change: { slides: [slide, slide] },
    message: /ids must be unique/,
  },
  { problem: 'a missing revision', change: { revision: undefined }, message: /Revision must be/ },
];

for (const { problem, change, message } of invalidUpdates) {
  test(`update rejects ${problem} and keeps the stored version`, async ({ request, workspace }) => {
    const before = await workspace.api.seed({ name: 'Deck', slides: slidesTitled('Goals') });

    const response = await request.put(
      `/api/workspaces/${workspace.id}/presentations/${before.id}`,
      { data: { ...before, ...change } },
    );

    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { message: expect.stringMatching(message) },
    });
    expect(await (await workspace.api.get(before.id)).json()).toEqual(before);
  });
}

test('a body that is not JSON is rejected without a server error', async ({
  request,
  workspace,
}) => {
  const url = `/api/workspaces/${workspace.id}/presentations`;

  const broken = await request.post(url, {
    headers: { 'Content-Type': 'application/json' },
    data: Buffer.from('{"name": "Deck"'),
  });
  expect(broken.status()).toBe(400);
  expect(await broken.json()).toMatchObject({ error: { code: 'INVALID_JSON' } });

  const form = await request.post(url, { form: { name: 'Deck' } });
  expect(form.status()).toBe(415);
});

test('unknown addresses and methods get a clear JSON error', async ({ request, workspace }) => {
  const unknown = await request.get('/api/nothing-here');
  expect(unknown.status()).toBe(404);
  expect(await unknown.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });

  const wrongMethod = await request.patch(`/api/workspaces/${workspace.id}/presentations`);
  expect(wrongMethod.status()).toBe(405);
});

test('an id cannot be used to read a file outside the workspace', async ({
  request,
  workspace,
}) => {
  const { id } = await workspace.api.seed({ name: 'Harborline rollout' });
  // The target exists. A server that decodes the id into a file path would answer with 200.
  for (const parent of ['..%2F', '..%5C', '%2e%2e%2f']) {
    const url = `/api/workspaces/other/presentations/${parent}${workspace.id}%2F${id}`;
    expect((await request.get(url)).status(), url).toBe(404);
  }
});
