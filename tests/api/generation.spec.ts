import type { GenerateResponse } from '../../app/shared/contracts.ts';
import { expect, test } from '../../framework/fixtures/test.ts';

test('generation returns the requested number of slides, repeatably', async ({ workspace }) => {
  const input = { topic: 'Harborline scheduling pilot', slideCount: 5 };

  const first = await workspace.api.generate(input);
  expect(first.status()).toBe(200);
  const reply = (await first.json()) as GenerateResponse;
  expect(reply.slides).toHaveLength(5);
  expect(reply.slides[0]?.title).toBe(input.topic);

  const second = await workspace.api.generate(input);
  expect(await second.json(), 'the simulator is deterministic').toEqual(reply);
});

for (const { scenario, status, code } of [
  { scenario: 'timeout', status: 504, code: 'GENERATION_TIMEOUT' },
  { scenario: 'malformed', status: 502, code: 'GENERATION_INVALID' },
  { scenario: 'partial', status: 502, code: 'GENERATION_INCOMPLETE' },
] as const) {
  test(`a ${scenario} reply is reported as an error, never as a short success`, async ({
    workspace,
  }) => {
    await workspace.setGeneration(scenario);

    const response = await workspace.api.generate({ topic: 'Pilot', slideCount: 4 });

    expect(response.status()).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  });
}

test('generation rejects a blank topic and an unsupported slide count', async ({ workspace }) => {
  expect((await workspace.api.generate({ topic: ' ', slideCount: 4 })).status()).toBe(400);
  expect((await workspace.api.generate({ topic: 'Pilot', slideCount: 2 })).status()).toBe(400);
  expect((await workspace.api.generate({ topic: 'Pilot', slideCount: 7 })).status()).toBe(400);
});
