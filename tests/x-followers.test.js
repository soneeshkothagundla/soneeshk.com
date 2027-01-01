import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GET } from '../api/x-followers.js';

test('only refreshes the public count when configured and retains the last valid reading', async (t) => {
  const originalToken = process.env.X_BEARER_TOKEN;
  t.after(() => {
    if (originalToken === undefined) delete process.env.X_BEARER_TOKEN;
    else process.env.X_BEARER_TOKEN = originalToken;
  });
  delete process.env.X_BEARER_TOKEN;
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 11) });
  let upstream;
  const mockFetch = t.mock.method(globalThis, 'fetch', async () => upstream);
  const reading = (count) => Response.json({ data: { public_metrics: { followers_count: count } } });

  const unconfigured = await GET();
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await unconfigured.json(), { count: null });
  assert.equal(mockFetch.mock.callCount(), 0);

  process.env.X_BEARER_TOKEN = 'test-token';
  upstream = reading(1004);
  const responses = await Promise.all([GET(), GET()]);
  const [first, concurrent] = await Promise.all(responses.map((response) => response.json()));
  assert.deepEqual(first, { count: 1004, checkedAt: new Date().toISOString() });
  assert.deepEqual(concurrent, first);
  assert.match(responses[0].headers.get('cache-control'), /s-maxage=240/);
  assert.equal(mockFetch.mock.callCount(), 1);
  const [url, options] = mockFetch.mock.calls[0].arguments;
  assert.equal(url, 'https://api.x.com/2/users/by/username/soneeshkk?user.fields=public_metrics');
  assert.equal(options.headers.Authorization, 'Bearer test-token');

  upstream = new Response(null, { status: 429 });
  t.mock.timers.tick(239999);
  assert.deepEqual(await (await GET()).json(), first);
  assert.equal(mockFetch.mock.callCount(), 1);
  t.mock.timers.tick(1);
  assert.deepEqual(await (await GET()).json(), first);
  assert.equal(mockFetch.mock.callCount(), 2);

  upstream = reading('0');
  t.mock.timers.tick(240000);
  assert.deepEqual(await (await GET()).json(), first);
  upstream = reading(0);
  t.mock.timers.tick(240000);
  assert.deepEqual(await (await GET()).json(), { count: 0, checkedAt: new Date().toISOString() });
  assert.equal(mockFetch.mock.callCount(), 4);
});
