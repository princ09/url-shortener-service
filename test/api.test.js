import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../server/server.js';
test('HTTP create, redirect, stats', async (t) => {
  await new Promise(r => server.listen(0, r)); t.after(() => server.close());
  const base = 'http://localhost:' + server.address().port;
  const r = await fetch(base + '/v1/links', { method: 'POST', body: JSON.stringify({ url: 'https://example.com/x' }) }); assert.equal(r.status, 201);
  const { code } = await r.json();
  const red = await fetch(base + '/' + code, { redirect: 'manual' }); assert.equal(red.status, 302); assert.equal(red.headers.get('location'), 'https://example.com/x');
  assert.equal((await (await fetch(base + `/v1/links/${code}/stats`)).json()).clicks, 1);
  assert.equal((await fetch(base + '/zzzzzzz')).status, 404);
  assert.equal((await fetch(base + '/v1/links', { method: 'POST', body: JSON.stringify({ url: 'ftp://x' }) })).status, 400);
});
