import test from 'node:test';
import assert from 'node:assert/strict';
import { Shortener, idToCode, codeToId, toBase62, fromBase62, LRU, TokenBucket, validateUrl } from '../docs/shortener.js';
test('base62 roundtrip', () => { for (const n of [0n, 1n, 61n, 62n, 123456789012345n]) assert.equal(fromBase62(toBase62(n)), n); });
test('id->code is a bijection, 7 chars, not sequential', () => {
  const seen = new Set(); for (let i = 1; i <= 20000; i++) { const c = idToCode(i); assert.equal(c.length, 7); assert.ok(!seen.has(c)); seen.add(c); }
  assert.equal(codeToId(idToCode(987654)), 987654n); assert.notEqual(idToCode(1001).slice(0, 5), idToCode(1002).slice(0, 5));
});
test('create + resolve + cache hit', () => {
  const s = new Shortener(); const { code } = s.create('https://example.com/a?b=1');
  const r1 = s.resolve(code); assert.equal(r1.status, 302); assert.equal(r1.location, 'https://example.com/a?b=1'); assert.equal(r1.src, 'cache');
  assert.equal(s.resolve('nope').status, 404);
});
test('alias conflicts and validation', () => {
  const s = new Shortener(); s.create('https://a.com', { alias: 'docs' });
  assert.throws(() => s.create('https://b.com', { alias: 'docs' }), (e) => e.status === 409);
  assert.throws(() => s.create('javascript:alert(1)'), /http/); assert.throws(() => s.create('not a url'), /invalid/);
  assert.throws(() => s.create('https://a.com', { alias: 'x y' }), /alias/);
});
test('expiry returns 410', () => { let t = 0; const s = new Shortener({ now: () => t }); const { code } = s.create('https://a.com', { ttlMs: 1000 }); assert.equal(s.resolve(code).status, 302); t = 1001; assert.equal(s.resolve(code).status, 410); });
test('LRU evicts least recently used; DB fallback refills', () => {
  const l = new LRU(2); l.set('a', 1); l.set('b', 2); l.get('a'); l.set('c', 3); assert.equal(l.get('b'), undefined); assert.equal(l.get('a'), 1);
  const s = new Shortener({ cacheSize: 1 }); const a = s.create('https://a.com').code; s.create('https://b.com'); assert.equal(s.resolve(a).src, 'db'); assert.equal(s.resolve(a).src, 'cache');
});
test('rate limit on create, refills over time', () => {
  let t = 0; const s = new Shortener({ now: () => t }); let n = 0; for (let i = 0; i < 20; i++) { try { s.create('https://a.com/' + i, { user: 'u' }); n++; } catch (e) { assert.equal(e.status, 429); } }
  assert.equal(n, 10); t += 1000; s.create('https://a.com/x', { user: 'u' });
});
test('analytics', () => { const s = new Shortener(); const { code } = s.create('https://a.com'); s.resolve(code, { country: 'IN' }); s.resolve(code, { country: 'IN' }); s.resolve(code, { country: 'US' }); assert.deepEqual(s.stats(code).countries, { IN: 2, US: 1 }); });
