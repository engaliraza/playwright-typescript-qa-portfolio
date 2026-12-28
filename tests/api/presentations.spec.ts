import { randomUUID } from 'node:crypto';
import type { Presentation, PresentationSummary } from '../../app/shared/contracts.ts';
import { buildSlide, slidesTitled } from '../../framework/fixtures/slides.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

test('create returns the new presentation and where to find it', async ({ request, workspace }) => {
  const response = await workspace.api.create({ name: '  Harborline rollout  ', theme: 'orchard' });

  expect(response.status()).toBe(201);
  const created = (await response.json()) as Presentation;
  expect(created).toMatchObject({
    name: 'Harborline rollout',
    theme: 'orchard',
    slides: [],
    revision: 1,
  });
  const location = response.headers()['location'] ?? '';
  expect(await (await request.get(location)).json()).toEqual(created);
});

test('an update is stored completely and in order', { tag: '@smoke' }, async ({ workspace }) => {
  const { id, revision } = await workspace.api.seed({ name: 'Draft' });
  const slides = [
    buildSlide({ layout: 'quote', align: 'center', title: 'Ünïcode, “quotes” & <b>markup</b>' }),
    buildSlide({ layout: 'split', align: 'right', title: '', body: 'Line one\nLine two' }),
  ];

  const response = await workspace.api.update(id, {
    name: 'Final',
    theme: 'graphite',
    slides,
    revision,
  });
  expect(response.status()).toBe(200);

  // Read it back with a separate request: the update response alone does not prove storage.
  const stored = await workspace.api.get(id);
  expect(stored.status()).toBe(200);
  expect(await stored.json()).toMatchObject({
    id,
    name: 'Final',
    theme: 'graphite',
    slides,
    revision: revision + 1,
  });
});

test('list describes every presentation, most recently changed first', async ({ workspace }) => {
  const first = await workspace.api.seed({ name: 'Created first' });
  const second = await workspace.api.seed({ name: 'Created second' });
  const { id, name, theme, revision } = first;
  await workspace.api.update(id, { name, theme, revision, slides: slidesTitled('One', 'Two') });

  const response = await workspace.api.list();
  expect(response.status()).toBe(200);
  const summaries = (await response.json()) as PresentationSummary[];
  expect(summaries).toEqual([
    expect.objectContaining({ id: first.id, name: 'Created first', slideCount: 2 }),
    expect.objectContaining({ id: second.id, name: 'Created second', slideCount: 0 }),
  ]);
});

test('delete is permanent, and repeating it reports a missing resource', async ({ workspace }) => {
  const { id } = await workspace.api.seed({ name: 'Harborline rollout' });

  expect((await workspace.api.remove(id)).status()).toBe(204);

  expect((await workspace.api.get(id)).status()).toBe(404);
  expect(await (await workspace.api.list()).json()).toEqual([]);
  expect((await workspace.api.remove(id)).status()).toBe(404);
});

test('operations on a presentation that never existed return 404', async ({ workspace }) => {
  const id = randomUUID();
  const update = { name: 'Ghost', theme: 'harbor' as const, slides: [], revision: 1 };

  for (const response of [
    await workspace.api.get(id),
    await workspace.api.update(id, update),
    await workspace.api.remove(id),
  ]) {
    expect(response.status()).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  }
  expect(await (await workspace.api.list()).json(), 'nothing was created').toEqual([]);
});

test('two presentations can share a name without affecting each other', async ({ workspace }) => {
  const first = await workspace.api.seed({ name: 'Weekly update' });
  const second = await workspace.api.seed({ name: 'Weekly update' });
  expect(second.id).not.toBe(first.id);

  await workspace.api.remove(first.id);
  expect((await workspace.api.get(second.id)).status()).toBe(200);
});

test('a presentation cannot be reached through another workspace', async ({
  request,
  workspace,
}) => {
  const { id } = await workspace.api.seed({ name: 'Harborline rollout' });

  const response = await request.get(`/api/workspaces/other-${workspace.id}/presentations/${id}`);

  expect(response.status()).toBe(404);
});

test('an update based on an old revision is rejected and changes nothing', async ({
  workspace,
}) => {
  const { id, name, theme, revision } = await workspace.api.seed({ name: 'Harborline rollout' });
  const save = (title: string) =>
    workspace.api.update(id, { name, theme, revision, slides: slidesTitled(title) });
  expect((await save('First')).status()).toBe(200);

  const late = await save('Second');

  expect(late.status()).toBe(409);
  expect(await late.json()).toMatchObject({ error: { code: 'STALE_REVISION' } });
  expect(await (await workspace.api.get(id)).json()).toMatchObject({
    slides: [{ title: 'First' }],
  });
});

test('when updates arrive at the same moment, exactly one wins', async ({ workspace }) => {
  const { id, name, theme, revision } = await workspace.api.seed({ name: 'Harborline rollout' });

  const responses = await Promise.all(
    ['A', 'B', 'C', 'D'].map((title) =>
      workspace.api.update(id, { name, theme, revision, slides: slidesTitled(title) }),
    ),
  );

  expect(responses.map((response) => response.status()).sort()).toEqual([200, 409, 409, 409]);
  const winner = (await responses.find((response) => response.ok())?.json()) as Presentation;
  expect(await (await workspace.api.get(id)).json()).toEqual(winner);
});
