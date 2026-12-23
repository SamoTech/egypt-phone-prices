// Run with node --experimental-strip-types --test tests/refresh.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../app/api/cron/scrape/route.ts';

test('price refresh only queues work on a configured backend', async (t) => {
  const original = process.env;
  process.env = { CRON_SECRET: 'test', ADMIN_TOKEN: 'dummy', NEXT_PUBLIC_API_URL: 'https://app.example/api' };
  t.after(() => { process.env = original; });
  const request = (token = 'test') => GET(new Request('https://app.example/api/cron/scrape', {
    headers: { authorization: 'Bearer ' + token },
  }));
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ queued: true }));
  assert.equal((await request('wrong')).status, 401);
  assert.equal((await request()).status, 500);
  for (const url of ['https://app.example/api', 'http://worker.example']) {
    process.env.BACKEND_URL = url;
    assert.equal((await request()).status, 503);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
  process.env.BACKEND_URL = 'https://worker.example/';
  assert.equal((await request()).status, 200);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url.href, 'https://worker.example/admin/trigger-scrape');
  assert.equal(options.redirect, 'error');
  assert.equal(options.method, 'POST');
  fetchMock.mock.mockImplementation(async () => Response.json({ queued: false }));
  assert.equal((await request()).status, 502);
});
